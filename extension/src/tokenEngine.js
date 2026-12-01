/* ==========================================================================
   Qwen Skin Studio · Semantic Token & Transparency Engine (tokenEngine.js)
   --------------------------------------------------------------------------
   Exposes `globalThis.__QWEN_SKIN_TOKEN_ENGINE__`:
   - Zero webpack hashed class names (anti-upgrade invariant)
   - Synchronizes all 7 parallel Qianwen CSS token namespaces (`--ty-*`,
     `--quark-*`, `--quark-style-*`, `--quark-pc-color-*`, `--color-*`,
     `--qw-code-*` / `--workbench-*` / `--chat-input-glow-*`, `--ant-color-*`)
   - Preserves and cleanly restores Qianwen's original `data-theme`,
     `data-theme-actual`, and `color-scheme-lock` attributes
   - Softens opaque canvas layout shells via computed-style inspection
     (`softenOpaqueShells()`) with strict card/dialog/artifact guardrails
   - WCAG 2.1 contrast calculator (`computeContrast(skin, tuning)`)
   ========================================================================== */
(function (root) {
  'use strict';

  const STYLE_ID = 'qw-skin-runtime-style';
  const SHELL_ATTR = 'data-qw-shell-layer';
  const SKIN_ATTR = 'data-qw-skin';
  const GROUND_ATTR = 'data-qw-ground';
  const ORIG_THEME_ATTR = 'data-qw-orig-theme';
  const SURFACE_ATTR = 'data-qw-surface';

  const RADIUS_MAP = {
    sharp: { card: '10px', control: '6px' },
    balanced: { card: '16px', control: '9px' },
    soft: { card: '22px', control: '12px' }
  };

  let origThemeSaved = false;
  let origHtmlTheme = null;
  let origHtmlThemeActual = null;
  let origColorSchemeLock = null;
  let origBootGround = 'light';
  let origQuarkTheme = null;
  let activeSkin = null;
  let activeTuning = null;
  let shellObserver = null;
  let themeAttrObserver = null;
  let shellTimer = 0;
  let shellFollowupTimer = 0;
  let resizeHandler = null;
  let clickScanHandler = null;
  let navScanHandler = null;
  const taggedShells = new Set();

  /* ---------------- Environment Helpers ---------------- */

  function isSettingsSurface() {
    try {
      if (root.__QWEN_SKIN_SURFACE__ === 'settings') return true;
      if (typeof location !== 'undefined') {
        const proto = String(location.protocol || '').toLowerCase();
        const host = String(location.hostname || '').toLowerCase();
        if (proto === 'chrome:' && host === 'qianwen-settings') return true;
      }
    } catch (_) {}
    return false;
  }

  /* ---------------- Colour & WCAG Math ---------------- */

  function parseColorToRgb(input) {
    if (!input || typeof input !== 'string') return null;
    const s = input.trim();
    if (s.startsWith('#')) {
      let hex = s.slice(1);
      if (hex.length === 3) {
        hex = hex
          .split('')
          .map(ch => ch + ch)
          .join('');
      }
      if (hex.length === 8) {
        hex = hex.slice(0, 6);
      }
      if (hex.length !== 6) return null;
      const n = parseInt(hex, 16);
      if (Number.isNaN(n)) return null;
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
    const m = s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
    if (m) {
      return [Number(m[1]), Number(m[2]), Number(m[3])];
    }
    return null;
  }

  function parseColorWithAlpha(input) {
    if (!input || typeof input !== 'string') return null;
    const s = input.trim();
    if (s === 'transparent') return [0, 0, 0, 0];
    const m = s.match(
      /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i
    );
    if (m) {
      let a = 1;
      if (m[4] !== undefined) {
        a = m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
      }
      return [Number(m[1]), Number(m[2]), Number(m[3]), Number.isNaN(a) ? 1 : a];
    }
    const rgb = parseColorToRgb(s);
    return rgb ? [rgb[0], rgb[1], rgb[2], 1] : null;
  }

  function hexToRgb(hex) {
    return parseColorToRgb(hex) || [14, 18, 36];
  }

  function rgbToHex(rgb) {
    return (
      '#' +
      rgb
        .slice(0, 3)
        .map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
        .join('')
    );
  }

  function rgba(color, alpha) {
    const [r, g, b] = hexToRgb(color);
    const a = Math.max(0, Math.min(1, Number(alpha)));
    return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
  }

  function mix(colorA, colorB, weightA) {
    const a = hexToRgb(colorA);
    const b = hexToRgb(colorB);
    const t = Math.max(0, Math.min(1, Number(weightA)));
    return rgbToHex([
      a[0] * t + b[0] * (1 - t),
      a[1] * t + b[1] * (1 - t),
      a[2] * t + b[2] * (1 - t)
    ]);
  }

  function relativeLuminance(color) {
    const [r, g, b] = hexToRgb(color);
    const linear = ch => {
      const v = ch / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
  }

  function contrastRatio(colorA, colorB) {
    const l1 = relativeLuminance(colorA);
    const l2 = relativeLuminance(colorB);
    const lighter = Math.max(l1, l2);
    const darker = Math.min(l1, l2);
    return (lighter + 0.05) / (darker + 0.05);
  }

  function pickInverseText(accentColor) {
    const darkInk = '#101426';
    const lightInk = '#ffffff';
    return contrastRatio(accentColor, darkInk) >= contrastRatio(accentColor, lightInk)
      ? darkInk
      : lightInk;
  }

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  function computeContrast(skin, tuning) {
    const tokens = (skin && skin.tokens) || {};
    const t = tuning || (skin && skin.defaults) || {};
    const isNative = !skin || skin.id === 'native' || skin.isNative;
    const baseBg = tokens['--ty-background-base'] || (skin && skin.baseGround === 'light' ? '#ffffff' : '#0e1224');
    const cardBg = tokens['--ty-background-card'] || tokens['--ty-background-input'] || baseBg;
    const textPrimary = tokens['--ty-text-primary'] || (skin && skin.baseGround === 'light' ? '#1f2329' : '#f4f6ff');
    const textSecondary = tokens['--ty-text-secondary'] || (skin && skin.baseGround === 'light' ? '#555b66' : '#c4cee8');
    const accent = t.accent || tokens['--ty-theme-primary'] || '#e5b969';
    const surfaceOp = typeof t.surfaceOpacity === 'number' ? t.surfaceOpacity : 0.8;

    const effectiveCard = isNative ? cardBg : mix(cardBg, baseBg, surfaceOp);
    const inverseInk = pickInverseText(accent);

    return {
      primary: round2(contrastRatio(textPrimary, effectiveCard)),
      secondary: round2(contrastRatio(textSecondary, baseBg)),
      button: round2(contrastRatio(inverseInk, accent))
    };
  }

  /* ---------------- Theme Attribute Preservation ---------------- */

  function saveOriginalThemeOnce() {
    if (origThemeSaved || typeof document === 'undefined') return;
    origThemeSaved = true;
    const html = document.documentElement;
    if (html) {
      origHtmlTheme = html.getAttribute('data-theme');
      origHtmlThemeActual = html.getAttribute('data-theme-actual');
      origColorSchemeLock = html.getAttribute('color-scheme-lock');
      const inferred = (origHtmlThemeActual || origHtmlTheme || origColorSchemeLock || '').toLowerCase();
      if (inferred === 'dark') {
        origBootGround = 'dark';
      } else if (inferred === 'light') {
        origBootGround = 'light';
      } else if (
        typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-color-scheme: dark)').matches
      ) {
        origBootGround = 'dark';
      } else {
        origBootGround = 'light';
      }
    }
    const quark = document.querySelector('.quark-root');
    if (quark) {
      origQuarkTheme = quark.getAttribute('data-theme');
    }
  }

  function restoreOriginalTheme() {
    if (typeof document === 'undefined') return;
    const html = document.documentElement;
    if (html) {
      html.removeAttribute(SKIN_ATTR);
      html.removeAttribute(GROUND_ATTR);
      html.removeAttribute(ORIG_THEME_ATTR);
      html.removeAttribute(SURFACE_ATTR);
      if (origThemeSaved) {
        if (origHtmlTheme === null) {
          html.removeAttribute('data-theme');
        } else {
          html.setAttribute('data-theme', origHtmlTheme);
        }
        if (origHtmlThemeActual === null) {
          html.removeAttribute('data-theme-actual');
        } else {
          html.setAttribute('data-theme-actual', origHtmlThemeActual);
        }
        if (origColorSchemeLock === null) {
          html.removeAttribute('color-scheme-lock');
        } else {
          html.setAttribute('color-scheme-lock', origColorSchemeLock);
        }
      }
    }
    const quark = document.querySelector('.quark-root');
    if (quark) {
      quark.removeAttribute(SKIN_ATTR);
      quark.removeAttribute(GROUND_ATTR);
      if (origThemeSaved) {
        if (origQuarkTheme === null) {
          quark.removeAttribute('data-theme');
        } else {
          quark.setAttribute('data-theme', origQuarkTheme);
        }
      }
    }
  }

  /* ---------------- Semantic Token CSS Builder ---------------- */

  function buildScrimGradient(baseHex, ground) {
    if (ground === 'light') {
      return (
        `radial-gradient(46% 52% at 56% 50%, ${rgba(baseHex, 0.74)} 0%, ${rgba(baseHex, 0.34)} 58%, transparent 100%), ` +
        `linear-gradient(92deg, ${rgba(baseHex, 0.68)} 0%, ${rgba(baseHex, 0.34)} 42%, ${rgba(baseHex, 0.06)} 74%, transparent 100%)`
      );
    }
    return (
      `radial-gradient(46% 52% at 56% 50%, ${rgba(baseHex, 0.72)} 0%, ${rgba(baseHex, 0.34)} 58%, transparent 100%), ` +
      `linear-gradient(92deg, ${rgba(baseHex, 0.66)} 0%, ${rgba(baseHex, 0.32)} 42%, ${rgba(baseHex, 0.05)} 74%, transparent 100%)`
    );
  }

  const EXTERNAL_TOKEN_KEY_RE = /^--(?:ty|qw)-[a-z0-9-]+$/i;
  const DERIVED_TOKEN_KEY_RE = /^--[a-z0-9_-]+$/i;
  const UNSAFE_TOKEN_VAL_RE = /[;{}<>\\]|\/\*|\burl\s*\(|@import\b|expression\s*\(|javascript\s*:|[\r\n]/i;

  function buildRuntimeCss(skin, tuning) {
    // Sanitize untrusted external skin.tokens BEFORE deriving the 7 Qianwen namespaces!
    const tokens = {};
    for (const [k, v] of Object.entries((skin && skin.tokens) || {})) {
      if (typeof k === 'string' && EXTERNAL_TOKEN_KEY_RE.test(k) && v !== undefined && v !== null) {
        const strVal = String(v).trim();
        if (strVal && !UNSAFE_TOKEN_VAL_RE.test(strVal)) {
          tokens[k] = strVal;
        }
      }
    }
    const ground = skin.baseGround === 'light' ? 'light' : 'dark';
    const isDark = ground === 'dark';

    const surfaceOp = Math.max(
      0.5,
      Math.min(0.98, typeof tuning.surfaceOpacity === 'number' ? tuning.surfaceOpacity : 0.8)
    );
    const scrimOp = Math.max(
      0,
      Math.min(1, typeof tuning.scrimOpacity === 'number' ? tuning.scrimOpacity : 0.72)
    );
    const radius = RADIUS_MAP[tuning.radiusStyle] || RADIUS_MAP.soft;

    const baseBg = tokens['--ty-background-base'] || (isDark ? '#0e1224' : '#f7f6fc');
    const sidebarBg = tokens['--ty-background-pc-sidebar'] || (isDark ? '#090c1a' : '#f3f1fb');
    const cardBg = tokens['--ty-background-card'] || (isDark ? '#161e3d' : '#ffffff');
    const popBg = tokens['--ty-background-pop'] || tokens['--ty-background-setting'] || cardBg;
    const settingBg = tokens['--ty-background-setting'] || popBg;
    const userQueryBg = tokens['--ty-background-user-query'] || (isDark ? '#253668' : '#ebf3ff');

    const textPrimary = tokens['--ty-text-primary'] || (isDark ? '#f4f6ff' : '#14192e');
    const textSecondary = tokens['--ty-text-secondary'] || (isDark ? '#c4cee8' : '#555b66');
    const textCaption = tokens['--ty-text-caption'] || (isDark ? '#94a2c7' : '#8e95a3');
    const primaryRgb = hexToRgb(textPrimary).join(', ');

    const defaultAccent = tokens['--ty-theme-primary'] || '#e5b969';
    const accent = tuning.accent || defaultAccent;
    const accentHover = isDark ? mix(accent, '#ffffff', 0.82) : mix(accent, '#000000', 0.86);
    const accentText = isDark ? mix(accent, '#ffffff', 0.88) : accent;
    const inverseInk = pickInverseText(accent);

    // Secondary harmonious cool tint (used for "本地电脑" badge, links, subtle cool highlights)
    const secondaryTint = tokens['--ty-text-link'] || (isDark ? '#7ba3ff' : '#4a6cf7');
    const secondaryText = isDark ? mix(secondaryTint, '#ffffff', 0.72) : secondaryTint;

    // 7-tier surface elevation hex ladder (mirrors native Qianwen's crisp multi-tier hierarchy)
    // On dark skins, lift toward secondaryTint (not pure white) so surfaces stay jewel-toned instead of muddy gray.
    const sidebarHex = sidebarBg;
    const promoHex = isDark ? mix(sidebarBg, cardBg, 0.50) : mix(sidebarBg, '#ffffff', 0.55);
    const answerHex = isDark ? mix(sidebarBg, cardBg, 0.42) : mix('#ffffff', baseBg, 0.84);
    const composerHex = isDark ? mix(cardBg, secondaryTint, 0.86) : '#ffffff';
    const elevatedHex = isDark ? mix(cardBg, secondaryTint, 0.72) : '#ffffff';
    const popHex = isDark ? mix(popBg, '#0c1228', 0.72) : '#ffffff';
    const menuHex = isDark ? mix(sidebarBg, popBg, 0.45) : '#ffffff';
    const settingSolidHex = isDark ? mix(baseBg, cardBg, 0.58) : '#ffffff';

    // Code block dark/light surfaces
    const codeHeaderHex = isDark ? mix(sidebarBg, cardBg, 0.35) : mix(sidebarBg, '#ffffff', 0.35);
    const codeBodyHex = isDark ? mix(sidebarBg, '#050814', 0.72) : mix('#ffffff', baseBg, 0.92);
    const codeCollapseHex = isDark ? mix(sidebarBg, cardBg, 0.55) : mix(sidebarBg, '#ffffff', 0.55);

    // Workbench SVG user bubble (hardcoded white `#ffffff` text inside — guarantee >= 7:1 contrast!)
    const workbenchBubbleHex = isDark
      ? mix(userQueryBg, '#111a3d', 0.65)
      : mix(accent, '#1e2745', 0.32);

    // Distinct glass RGBA tiers so sidebar < recessed tray < track < promo < composer < elevated < pop
    const sidebarRgba = rgba(sidebarHex, Math.min(0.92, Math.max(0.78, surfaceOp * 0.98)));
    const promoRgba = rgba(promoHex, Math.min(0.88, Math.max(0.68, surfaceOp * 0.90)));
    const composerRgba = rgba(composerHex, Math.min(0.94, surfaceOp + 0.10));
    const elevatedRgba = rgba(elevatedHex, Math.min(0.96, surfaceOp + 0.14));
    const cardGlassRgba = rgba(cardBg, Math.min(0.92, surfaceOp + 0.06));
    const answerCardRgba = rgba(answerHex, Math.min(0.88, surfaceOp * 0.96));
    const userMsgRgba = rgba(userQueryBg, Math.min(0.92, surfaceOp + 0.10));
    const popRgba = rgba(popHex, Math.min(0.97, surfaceOp + 0.16));
    const menuRgba = rgba(menuHex, Math.min(0.96, surfaceOp + 0.15));
    const settingRgba = rgba(settingBg, Math.min(0.96, surfaceOp + 0.15));
    const baseGlassRgba = rgba(baseBg, Math.min(0.90, surfaceOp));

    // Recessed interactive layers with exact 2x step (`option` -> `tag`), matching native Qianwen:
    // - `--ty-background-option` (9% light-tint on dark / 4% on light): hover rows, table th, Workbench outer tray
    // - `--ty-background-tag`    (17% light-tint on dark / 7.5% on light): 日常|工作 track, selected chat row, local path pill
    const optionRgba = isDark ? rgba(secondaryTint, 0.10) : rgba('#0d1226', 0.042);
    const trackRgba = isDark ? rgba(secondaryTint, 0.18) : rgba('#0d1226', 0.078);
    const optionHoverRgba = isDark ? rgba(secondaryTint, 0.21) : rgba('#0d1226', 0.092);
    const optionOnRgba = isDark ? rgba(secondaryTint, 0.22) : rgba(accent, 0.14);
    const weakenRgba = isDark ? rgba(accent, 0.14) : rgba(accent, 0.09);
    const areaRgba = isDark ? rgba(accent, 0.24) : rgba(accent, 0.15);
    const accentCardBorderRgba = rgba(accent, isDark ? 0.30 : 0.20);
    const inlineCodeBg = isDark ? rgba(secondaryTint, 0.18) : rgba('#0d1226', 0.065);
    const inlineCodeColor = isDark ? mix(secondaryTint, '#ffffff', 0.32) : textPrimary;

    // 1. Primary `--ty-*` semantic tokens
    tokens['--ty-theme-primary'] = accent;
    tokens['--ty-color-primary'] = accent;
    tokens['--ty-text-theme'] = accentText;
    tokens['--ty-text-theme50'] = rgba(accent, 0.56);
    tokens['--ty-text-theme-50'] = rgba(accent, 0.56);
    tokens['--ty-text-theme70'] = rgba(accent, 0.78);
    tokens['--ty-text-link'] = secondaryText;
    tokens['--ty-text-primary'] = textPrimary;
    tokens['--ty-text-line-base'] = textPrimary;
    tokens['--ty-color-text-line'] = textPrimary;
    tokens['--ty-text-black'] = textPrimary;
    tokens['--ty-text-secondary'] = textSecondary;
    tokens['--ty-text-caption'] = textCaption;
    tokens['--ty-text-tertiary'] = textCaption;
    tokens['--ty-text-on-inverse'] = inverseInk;
    tokens['--ty-text-inverse'] = inverseInk;
    tokens['--ty-text-white'] = '#ffffff';
    tokens['--ty-text-white70'] = 'rgba(255, 255, 255, 0.72)';
    tokens['--ty-text-white50'] = 'rgba(255, 255, 255, 0.52)';
    tokens['--ty-text-opacity60'] = isDark
      ? 'rgba(236, 241, 255, 0.88)'
      : 'rgba(22, 28, 52, 0.84)';
    tokens['--ty-text-disabled'] = isDark
      ? 'rgba(196, 210, 240, 0.42)'
      : 'rgba(22, 28, 52, 0.34)';
    tokens['--ty-text-primary-rgb'] = primaryRgb;
    tokens['--ty-default-black-100'] = textPrimary;

    // Critical CTA pair lock: `--ty-background-black-button` + `--ty-line-circle`
    tokens['--ty-background-button'] = accent;
    tokens['--ty-background-button-hover'] = accentHover;
    tokens['--ty-background-black-button'] = accent;
    tokens['--ty-line-circle'] = inverseInk;
    tokens['--ty-background-radio-selected'] = accent;
    tokens['--ty-background-select'] = rgba(accent, isDark ? 0.28 : 0.20);

    // Status & alert tokens (fills 17 undefined-but-referenced `--ty-*` vars)
    tokens['--ty-danger'] = isDark ? '#ff6b6b' : '#e53935';
    tokens['--ty-text-error'] = isDark ? '#ff7878' : '#d93025';
    tokens['--ty-danger-background'] = isDark ? 'rgba(255, 86, 86, 0.16)' : 'rgba(229, 57, 53, 0.10)';
    tokens['--ty-warning'] = isDark ? '#f6c367' : '#d97706';
    tokens['--ty-warning-background'] = isDark ? 'rgba(246, 195, 103, 0.14)' : 'rgba(245, 158, 11, 0.10)';
    tokens['--ty-success'] = isDark ? '#4ade80' : '#16a34a';
    tokens['--ty-success-background'] = isDark ? 'rgba(74, 222, 128, 0.14)' : 'rgba(22, 163, 74, 0.10)';

    // Surface assignments
    tokens['--ty-background-base'] = 'transparent';
    // AntD DatePicker.colorBgElevated binds `--ty-color-bg-base` directly — NEVER set transparent!
    tokens['--ty-color-bg-base'] = popRgba;
    // Active segmented pill, Skills cards, Switch thumb (`--quark-white`), artifact preview panel
    tokens['--ty-background-primary'] = elevatedRgba;
    tokens['--ty-background-pc-sidebar'] = sidebarRgba;
    tokens['--ty-background-light'] = promoRgba;
    tokens['--ty-background-light-gray'] = promoRgba;
    tokens['--ty-background-light-grey'] = trackRgba;
    tokens['--ty-background-secondary'] = promoRgba;
    tokens['--ty-background-capsule'] = composerRgba;
    tokens['--ty-background-input'] = composerRgba;
    // True native semantic of `--ty-background-card`: translucent theme tint (promo badge border / range highlight)
    tokens['--ty-background-card'] = accentCardBorderRgba;
    tokens['--ty-background-answer-card'] = answerCardRgba;
    tokens['--ty-background-user-query'] = userMsgRgba;
    tokens['--ty-background-query'] = userMsgRgba;
    tokens['--ty-background-area'] = areaRgba;
    tokens['--ty-background-option'] = optionRgba;
    tokens['--ty-background-option-on'] = optionOnRgba;
    tokens['--ty-background-gray-button-hover'] = optionHoverRgba;
    tokens['--ty-background-hover'] = isDark ? rgba(secondaryTint, 0.15) : rgba(accent, 0.09);
    tokens['--ty-color-fill-hover'] = isDark ? rgba(secondaryTint, 0.15) : rgba(accent, 0.09);
    tokens['--ty-fill-primary'] = elevatedRgba;
    tokens['--ty-background-tag'] = trackRgba;
    tokens['--ty-background-weaken'] = weakenRgba;
    tokens['--ty-background-pop'] = popRgba;
    tokens['--ty-background-floating'] = popRgba;
    tokens['--ty-background-menu'] = menuRgba;
    tokens['--ty-background-setting'] = settingRgba;
    tokens['--ty-background-toast'] = isDark ? 'rgba(9, 13, 28, 0.96)' : 'rgba(20, 26, 48, 0.94)';
    tokens['--ty-background-white80'] = composerRgba;
    tokens['--ty-background-white50'] = rgba(cardBg, 0.56);
    tokens['--ty-background-white20'] = rgba(secondaryTint, 0.16);
    // Eliminates harsh pure-white 42x42 icon bricks in Skills plaza on dark skins
    // (`--ty-text-white` stays `#ffffff`, Switch thumb uses `--quark-white`)
    tokens['--ty-white'] = isDark ? rgba(mix(cardBg, '#ffffff', 0.78), 0.82) : '#ffffff';

    // Borders & elevation shadows (3-step border ladder)
    tokens['--ty-line-parting'] = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(18, 24, 52, 0.07)';
    tokens['--ty-line-divider'] = isDark ? 'rgba(255, 255, 255, 0.09)' : 'rgba(18, 24, 52, 0.08)';
    tokens['--ty-line-border'] = isDark ? rgba(accent, 0.22) : rgba(accent, 0.18);
    tokens['--ty-line-capsule'] = isDark ? rgba(secondaryTint, 0.30) : rgba(accent, 0.20);
    tokens['--ty-line-heavier'] = isDark ? rgba(accent, 0.44) : rgba(accent, 0.34);
    tokens['--ty-line-tag'] = isDark ? rgba(secondaryTint, 0.24) : rgba(accent, 0.16);
    tokens['--ty-line-theme'] = rgba(accent, isDark ? 0.78 : 0.66);
    tokens['--ty-line-theme20'] = rgba(accent, isDark ? 0.24 : 0.18);
    tokens['--ty-line-theme50'] = rgba(accent, isDark ? 0.52 : 0.42);
    tokens['--ty-line-theme-disabled'] = rgba(accent, isDark ? 0.22 : 0.16);
    tokens['--ty-line-black'] = textPrimary;
    tokens['--ty-shadow1'] = isDark
      ? `0 4px 14px -2px rgba(2, 5, 16, 0.54), 0 0 0 1px ${rgba(accent, 0.22)}`
      : '0 4px 12px -2px rgba(22, 28, 58, 0.10), 0 0 0 1px rgba(22, 28, 58, 0.06)';
    tokens['--ty-shadow2'] = isDark
      ? '0 14px 36px -8px rgba(2, 5, 16, 0.64)'
      : '0 12px 32px -8px rgba(22, 28, 58, 0.14)';
    tokens['--ty-shadow3'] = isDark
      ? '0 22px 54px -6px rgba(2, 5, 16, 0.78)'
      : '0 18px 44px -8px rgba(22, 28, 58, 0.18)';

    // 2. Quark alias layer (beats `.qwen-root.qwen-root` hardcoded overrides)
    tokens['--quark-seablue'] = secondaryText;
    tokens['--quark-themecolor'] = accent;
    tokens['--quark-background-option-on'] = optionOnRgba;
    tokens['--quark-background-weaken'] = weakenRgba;
    tokens['--quark-sea-blue10'] = rgba(secondaryTint, 0.12);
    tokens['--quark-sea-blue20'] = rgba(secondaryTint, 0.24);
    tokens['--quark-sea-blue50'] = rgba(secondaryTint, 0.52);
    tokens['--quark-white'] = elevatedRgba;
    tokens['--quark-ash50-opaque'] = sidebarRgba;
    tokens['--quark-gray5'] = optionRgba;
    tokens['--quark-gray10'] = trackRgba;
    tokens['--quark-gray10-opaque'] = optionHoverRgba;
    tokens['--quark-white-button'] = composerRgba;
    tokens['--quark-chatblue'] = userMsgRgba;

    // 3. `--quark-pc-color-*` & `--qwen-pc-color-*` (inline code & artifact / VIP cards)
    tokens['--quark-pc-color-content-gray'] = textPrimary;
    tokens['--quark-pc-color-content-gray10'] = inlineCodeBg;
    tokens['--quark-pc-color-content-gray20'] = isDark ? rgba(secondaryTint, 0.22) : rgba('#0d1226', 0.12);
    tokens['--quark-pc-color-content-gray30'] = isDark ? rgba(secondaryTint, 0.30) : rgba('#0d1226', 0.18);
    tokens['--quark-pc-color-content-gray50'] = textCaption;
    tokens['--quark-pc-color-content-gray70'] = textSecondary;
    tokens['--quark-pc-color-chroma-blue-link'] = secondaryText;
    tokens['--quark-pc-color-chroma-theme-color10'] = weakenRgba;
    tokens['--quark-pc-color-chroma-theme-color20'] = areaRgba;
    tokens['--qwen-pc-color-background-white-white'] = elevatedRgba;
    tokens['--qwen-pc-color-background-gray-bg-ash50-opaque'] = sidebarRgba;
    tokens['--qwen-pc-color-background-secondary-white-white-button'] = composerRgba;
    tokens['--qwen-pc-color-chroma-theme-color'] = accent;
    tokens['--qwen-pc-color-chroma-blue-link'] = secondaryText;

    // 4. Markdown `--color-*`, inline code & code blocks
    tokens['--color-bg'] = 'transparent';
    tokens['--color-canvas-default'] = 'transparent';
    tokens['--color-canvas-subtle'] = optionRgba;
    tokens['--color-fg-default'] = textPrimary;
    tokens['--color-li-default'] = textPrimary;
    tokens['--color-li-before-bg'] = accent;
    tokens['--color-heading'] = isDark ? '#ffffff' : textPrimary;
    tokens['--color-strong'] = isDark ? '#ffffff' : textPrimary;
    tokens['--color-link'] = secondaryText;
    tokens['--color-link-border'] = rgba(secondaryTint, 0.40);
    tokens['--color-qk-link-border'] = rgba(secondaryTint, 0.40);
    tokens['--color-Text_Black'] = textPrimary;
    tokens['--color-Text_Grey1'] = textSecondary;
    tokens['--color-Text_Grey2'] = textCaption;
    tokens['--color-inline-code-bg'] = inlineCodeBg;
    tokens['--color-inline-code-color'] = inlineCodeColor;
    tokens['--qw-inline-code-bg'] = inlineCodeBg;
    tokens['--qw-inline-code-color'] = inlineCodeColor;
    tokens['--color-table-border'] = tokens['--ty-line-border'];
    tokens['--color-border-default'] = tokens['--ty-line-border'];
    tokens['--color-table-head-bg'] = optionRgba;
    tokens['--color-table-head-th-bg'] = optionRgba;
    tokens['--color-table-head-th-color'] = textPrimary;
    tokens['--color-table-row-color'] = textPrimary;
    tokens['--color-table-row-border'] = tokens['--ty-line-parting'];
    tokens['--qw-code-header-bg'] = codeHeaderHex;
    tokens['--qw-code-body-bg'] = codeBodyHex;
    tokens['--qw-code-collapse-bg'] = codeCollapseHex;
    tokens['--qw-code-token-blue'] = isDark ? '#8bb4ff' : '#2f54eb';
    tokens['--ifm-code-background'] = codeBodyHex;

    // 5. Feature-module private tokens (Glow Composer + Workbench + Skills)
    tokens['--chat-input-glow-surface-bg'] = composerRgba;
    tokens['--chat-input-glow-blue-1'] = accent;
    tokens['--chat-input-glow-blue-2'] = secondaryTint;
    tokens['--chat-input-glow-blue-3'] = mix(accent, '#ffffff', 0.55);
    tokens['--chat-input-glow-gray-1'] = isDark ? rgba(accent, 0.35) : rgba('#1a2240', 0.20);
    tokens['--chat-input-glow-gray-2'] = isDark ? rgba(secondaryTint, 0.30) : rgba('#1a2240', 0.14);
    tokens['--workbench-question-background'] = workbenchBubbleHex;
    tokens['--workbench-inline-skill-color'] = isDark ? '#9ec0ff' : secondaryTint;
    tokens['--workbench-inline-plugin-color'] = isDark ? mix(accent, '#ffffff', 0.72) : accent;
    tokens['--workbench-inline-file-color'] = isDark ? '#9ec0ff' : secondaryTint;
    tokens['--workbench-detail-card-surface'] = composerRgba;
    tokens['--tool-call-step-text-color'] = tokens['--ty-text-opacity60'];
    tokens['--expert-suite-background'] = isDark
      ? `linear-gradient(135deg, ${rgba(mix(cardBg, secondaryTint, 0.72), 0.85)} 0%, ${rgba(mix(cardBg, accent, 0.82), 0.72)} 100%)`
      : `linear-gradient(135deg, ${rgba(sidebarBg, 0.92)} 0%, ${rgba(accent, 0.14)} 100%)`;
    tokens['--subscribe-entry-tag-gradient'] = isDark
      ? `linear-gradient(90deg, ${accent}, ${mix(secondaryTint, '#ffffff', 0.65)})`
      : `linear-gradient(90deg, ${accent}, ${secondaryTint})`;

    // 6. AntD runtime CSS variables (protects light-booted React & native Settings window)
    tokens['--ant-color-primary'] = accent;
    tokens['--ant-color-bg-base'] = settingSolidHex;
    tokens['--ant-color-bg-container'] = isDark ? rgba(cardBg, 0.86) : '#ffffff';
    tokens['--ant-color-bg-elevated'] = popRgba;
    tokens['--ant-color-text'] = textPrimary;
    tokens['--ant-color-text-secondary'] = textSecondary;
    tokens['--ant-color-text-tertiary'] = textCaption;
    tokens['--ant-color-border'] = tokens['--ty-line-border'];
    tokens['--ant-color-border-secondary'] = tokens['--ty-line-parting'];
    tokens['--ant-color-fill-tertiary'] = optionRgba;
    tokens['--ant-color-fill-secondary'] = trackRgba;

    // 7. `--quark-style-*` (beats vendor-async-shared.css `!important` rules on citations, Office cards & Settings window)
    const quarkStyleVars = {
      '--quark-style-white-color': settingSolidHex,
      '--quark-style-white-button-color': composerRgba,
      '--quark-style-ash-50-opaque-color': isDark ? sidebarHex : sidebarBg,
      '--quark-style-ash-color': isDark ? mix(sidebarHex, settingSolidHex, 0.5) : sidebarBg,
      '--quark-style-gray-color': textPrimary,
      '--quark-style-black-color': textPrimary,
      '--quark-style-gray-70-color': textSecondary,
      '--quark-style-gray-50-color': textCaption,
      '--quark-style-gray-20-color': isDark ? rgba(secondaryTint, 0.26) : rgba('#0d1226', 0.14),
      '--quark-style-gray-10-color': isDark ? rgba(accent, 0.22) : rgba('#0d1226', 0.08),
      '--quark-style-gray-5-color': isDark ? rgba(secondaryTint, 0.09) : rgba('#0d1226', 0.038),
      '--quark-style-theme-color-color': accentText
    };

    const derivedVars = {
      '--qw-base-ground': baseBg,
      '--qw-base-glass': baseGlassRgba,
      '--qw-sidebar-rgba': sidebarRgba,
      '--qw-card-rgba': cardGlassRgba,
      '--qw-card-glass-rgba': cardGlassRgba,
      '--qw-input-rgba': composerRgba,
      '--qw-elevated-rgba': elevatedRgba,
      '--qw-pop-rgba': popRgba,
      '--qw-setting-rgba': settingRgba,
      '--qw-setting-solid': settingSolidHex,
      '--qw-user-msg-rgba': userMsgRgba,
      '--qw-accent': accent,
      '--qw-accent-hover': accentHover,
      '--qw-on-accent': inverseInk,
      '--qw-btn-gradient': `linear-gradient(135deg, ${mix(accent, '#ffffff', 0.8)} 0%, ${mix(accent, '#000000', 0.82)} 100%)`,
      '--qw-btn-glow': `0 6px 22px ${rgba(accent, 0.4)}`,
      '--qw-focus-ring': `0 0 0 1px ${rgba(accent, 0.56)}, 0 16px 40px -12px ${rgba(accent, 0.44)}`,
      '--qw-surface-blur': '18px',
      '--qw-radius-card': radius.card,
      '--qw-radius-control': radius.control,
      '--qw-scrim-gradient': buildScrimGradient(baseBg, ground),
      '--qw-scrim-opacity': String(scrimOp)
    };

    const allVarLines = [];
    for (const [k, v] of Object.entries(tokens)) {
      if (
        typeof k === 'string' &&
        DERIVED_TOKEN_KEY_RE.test(k) &&
        v !== undefined &&
        v !== null
      ) {
        const strVal = String(v).trim();
        if (strVal && !UNSAFE_TOKEN_VAL_RE.test(strVal)) {
          allVarLines.push(`  ${k}: ${strVal};`);
        }
      }
    }
    for (const [k, v] of Object.entries(quarkStyleVars)) {
      allVarLines.push(`  ${k}: ${v} !important;`);
    }
    for (const [k, v] of Object.entries(derivedVars)) {
      allVarLines.push(`  ${k}: ${v};`);
    }

    const scopeSelector = [
      `html.qwen-root.qwen-root[${SKIN_ATTR}]`,
      `html.qwen-root.qwen-root[${SKIN_ATTR}][data-theme]`,
      `html.qwen-root[${SKIN_ATTR}]`,
      `html.qwen-root[${SKIN_ATTR}][data-theme]`,
      `.quark-root.quark-root[${SKIN_ATTR}]`,
      `.quark-root[${SKIN_ATTR}]`,
      `html[${SKIN_ATTR}][color-scheme-lock]`,
      `html[${SKIN_ATTR}][data-theme]`,
      `html[${SKIN_ATTR}]`,
      `:root[${SKIN_ATTR}]`
    ].join(',\n');

    return `/* Qwen Skin Studio Runtime Styles — Zero Hash Class Dependency */
${scopeSelector} {
  color-scheme: ${ground};
${allVarLines.join('\n')}
}

/* ==========================================================================
   1. Transparent Outer & Mid-Level Canvas Wrappers (Main Window Only)
   Preserves elevated --ty-background-primary on active tabs, cards & dialogs
   ========================================================================== */
html[${SKIN_ATTR}]:not([${SURFACE_ATTR}="settings"]),
html[${SKIN_ATTR}]:not([${SURFACE_ATTR}="settings"]) body,
html[${SKIN_ATTR}]:not([${SURFACE_ATTR}="settings"]) #ice-container,
html[${SKIN_ATTR}]:not([${SURFACE_ATTR}="settings"]) #root,
html[${SKIN_ATTR}]:not([${SURFACE_ATTR}="settings"]) #app,
html[${SKIN_ATTR}]:not([${SURFACE_ATTR}="settings"]) #qianwen-left-panel,
html[${SKIN_ATTR}]:not([${SURFACE_ATTR}="settings"]) #qw-chat-content,
html[${SKIN_ATTR}]:not([${SURFACE_ATTR}="settings"]) .chat-room-outer-wrap,
html[${SKIN_ATTR}]:not([${SURFACE_ATTR}="settings"]) .text-area-slot-container,
html[${SKIN_ATTR}]:not([${SURFACE_ATTR}="settings"]) .text-area-slot-container::before,
html[${SKIN_ATTR}]:not([${SURFACE_ATTR}="settings"]) main,
html[${SKIN_ATTR}]:not([${SURFACE_ATTR}="settings"]) [data-pcwork-workspace],
html[${SKIN_ATTR}]:not([${SURFACE_ATTR}="settings"]) [data-pcwork-panel],
html[${SKIN_ATTR}]:not([${SURFACE_ATTR}="settings"]) [data-pcwork-conversation],
html[${SKIN_ATTR}]:not([${SURFACE_ATTR}="settings"]) [data-workbench-messages-shell="true"],
html[${SKIN_ATTR}]:not([${SURFACE_ATTR}="settings"]) [${SHELL_ATTR}="canvas"] {
  background: transparent !important;
  background-color: transparent !important;
}

/* Clear deep canvas & disclaimer .bg-primary wrappers inside chat pane without flattening buttons/keycaps/cards */
html[${SKIN_ATTR}]:not([${SURFACE_ATTR}="settings"]) #qw-chat-content .bg-primary:not(button):not([role="button"]):not([role="dialog"]):not([role="menu"]):not([role="listbox"]):not([role="tab"]):not(span):not(input):not(article):not([data-chat-input-shell="true"]),
html[${SKIN_ATTR}]:not([${SURFACE_ATTR}="settings"]) #qianwen-left-panel > .bg-primary,
html[${SKIN_ATTR}]:not([${SURFACE_ATTR}="settings"]) main header {
  background-color: transparent !important;
}

/* Keep Qianwen root above backdrop (z-index: 0) without trapping body-level modals */
html[${SKIN_ATTR}]:not([${SURFACE_ATTR}="settings"]) #ice-container,
html[${SKIN_ATTR}]:not([${SURFACE_ATTR}="settings"]) #root,
html[${SKIN_ATTR}]:not([${SURFACE_ATTR}="settings"]) #app {
  position: relative;
  z-index: 1;
}

/* Subtle readability halo for caption/disclaimer text directly over dark wallpaper */
html[${SKIN_ATTR}][${GROUND_ATTR}="dark"]:not([${SURFACE_ATTR}="settings"]) #qw-chat-content .text-caption {
  text-shadow: 0 1px 8px rgba(5, 8, 22, 0.78);
}

/* Frosted glass treatment for sticky headers (e.g. Skills Plaza category bar) so scrolled cards never collide with text */
html[${SKIN_ATTR}]:not([${SURFACE_ATTR}="settings"]) [${SHELL_ATTR}="sticky"] {
  background-color: ${isDark ? rgba(sidebarHex, 0.74) : rgba('#ffffff', 0.80)} !important;
  backdrop-filter: blur(16px) saturate(1.28);
  -webkit-backdrop-filter: blur(16px) saturate(1.28);
  border-bottom: 1px solid var(--ty-line-parting);
}

html[${SKIN_ATTR}] body {
  color: var(--ty-text-primary);
}

/* ==========================================================================
   2. Left Sidebar vs Right Artifact Preview Panel Decoupling
   ========================================================================== */
html[${SKIN_ATTR}]:not([${SURFACE_ATTR}="settings"]) aside:not([data-artifact-preview-panel]),
html[${SKIN_ATTR}]:not([${SURFACE_ATTR}="settings"]) nav,
html[${SKIN_ATTR}]:not([${SURFACE_ATTR}="settings"]) [${SHELL_ATTR}="sidebar"] {
  background-color: var(--qw-sidebar-rgba) !important;
  backdrop-filter: blur(var(--qw-surface-blur)) saturate(1.32);
  -webkit-backdrop-filter: blur(var(--qw-surface-blur)) saturate(1.32);
}

html[${SKIN_ATTR}]:not([${SURFACE_ATTR}="settings"]) aside:not([data-artifact-preview-panel]) {
  border-right: 1px solid var(--ty-line-border);
}

html[${SKIN_ATTR}] [data-artifact-preview-panel="true"] {
  background-color: var(--ty-background-primary);
  border-left: 1px solid var(--ty-line-border);
  backdrop-filter: blur(var(--qw-surface-blur)) saturate(1.28);
  -webkit-backdrop-filter: blur(var(--qw-surface-blur)) saturate(1.28);
}

/* Crisp segmented switch contrast (日常 / 工作) */
html[${SKIN_ATTR}] [role="tablist"][aria-label="对话模式"] {
  border: 1px solid var(--ty-line-parting);
}
html[${SKIN_ATTR}] [role="tablist"][aria-label="对话模式"] [role="tab"][aria-selected="true"] {
  background-color: var(--qw-elevated-rgba) !important;
  color: var(--ty-text-primary) !important;
  box-shadow: var(--ty-shadow1);
}

/* ==========================================================================
   3. Composer Shell (Scoped Strictly to [data-chat-input-shell="true"])
   Generic .bg-capsule stays clean so model dropdown rows & Skills 38x24
   "安装" buttons are never polluted with giant composer shadows
   ========================================================================== */
html[${SKIN_ATTR}] [data-chat-input-shell="true"] {
  background-color: var(--qw-input-rgba) !important;
  --chat-input-glow-surface-bg: var(--qw-input-rgba);
  border-color: var(--ty-line-heavier);
  backdrop-filter: blur(var(--qw-surface-blur)) saturate(1.35);
  -webkit-backdrop-filter: blur(var(--qw-surface-blur)) saturate(1.35);
  box-shadow: var(--ty-shadow2), inset 0 1px 0 ${isDark ? 'rgba(255, 255, 255, 0.09)' : 'rgba(255, 255, 255, 0.78)'};
}

html[${SKIN_ATTR}] [data-chat-input-shell="true"]:focus-within {
  border-color: var(--ty-line-theme);
  box-shadow: var(--qw-focus-ring), inset 0 1px 0 ${isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.90)'};
}

/* Promo & light-gray secondary cards */
html[${SKIN_ATTR}] .bg-light-gray {
  backdrop-filter: blur(14px) saturate(1.24);
  -webkit-backdrop-filter: blur(14px) saturate(1.24);
  border-color: var(--ty-line-border);
}

/* ==========================================================================
   4. Multi-turn Chat Bubbles, Markdown, Code Blocks & Office Cards
   ========================================================================== */
html[${SKIN_ATTR}] .merged-question-bubble,
html[${SKIN_ATTR}] .question-text-card:not(.merged-question-bubble .question-text-card) {
  border: 1px solid var(--ty-line-capsule);
  backdrop-filter: blur(14px) saturate(1.28);
  -webkit-backdrop-filter: blur(14px) saturate(1.28);
  box-shadow: var(--ty-shadow1);
}

html[${SKIN_ATTR}] .merged-question-bubble .question-text-card,
html[${SKIN_ATTR}] .merged-question-bubble-wrapper .question-text-card {
  border: none !important;
  box-shadow: none !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  background: transparent !important;
}

html[${SKIN_ATTR}] .answer-common-card {
  color: var(--ty-text-primary);
}

html[${SKIN_ATTR}] #qk-markdown-react.qk-markdown,
html[${SKIN_ATTR}] .markdown-typo-inline #qk-markdown-react.qk-markdown {
  --qw-code-header-bg: ${codeHeaderHex};
  --qw-code-body-bg: ${codeBodyHex};
  --qw-code-collapse-bg: ${codeCollapseHex};
  --qw-code-token-blue: ${isDark ? '#8bb4ff' : '#2f54eb'};
  --ifm-code-background: ${codeBodyHex};
  --color-inline-code-bg: ${inlineCodeBg};
  --color-inline-code-color: ${inlineCodeColor};
  --qw-inline-code-bg: ${inlineCodeBg};
  --qw-inline-code-color: ${inlineCodeColor};
}

html[${SKIN_ATTR}] .qk-md-code {
  border: 1px solid var(--ty-line-tag);
}

/* Dark rescue for React light-locked Workbench code blocks */
html[${SKIN_ATTR}][${GROUND_ATTR}="dark"] [data-work-code-block="true"] {
  background-color: ${codeBodyHex} !important;
  color: ${textPrimary} !important;
  border-color: var(--ty-line-border) !important;
}
html[${SKIN_ATTR}][${GROUND_ATTR}="dark"] [data-work-code-block="true"] .linenumber {
  color: ${textCaption} !important;
}

/* Override local hardcoded #3a3d42 on Workbench SVG user bubbles (guaranteed >= 7:1 contrast vs white text) */
html[${SKIN_ATTR}] [data-workbench-messages-shell="true"] *,
html[${SKIN_ATTR}] [data-work-parent-user-item-id],
html[${SKIN_ATTR}] [data-work-parent-user-item-id] * {
  --workbench-question-background: ${workbenchBubbleHex} !important;
  --workbench-inline-skill-color: ${isDark ? '#9ec0ff' : secondaryTint} !important;
  --workbench-inline-plugin-color: ${isDark ? mix(accent, '#ffffff', 0.72) : accent} !important;
}

/* Dark rescue for inline rgb(255, 255, 255) background Office document attachment cards in chat */
html[${SKIN_ATTR}][${GROUND_ATTR}="dark"] #qw-chat-content [style*="background"][style*="rgb(255, 255, 255)"] {
  background-color: var(--qw-card-glass-rgba) !important;
  background-image: linear-gradient(106deg, ${rgba(secondaryTint, 0.16)} 5%, ${rgba(accent, 0.08)} 52%, transparent 92%) !important;
  border-color: var(--ty-line-border) !important;
  color: var(--ty-text-primary) !important;
}

/* ==========================================================================
   5. Light/Dark Booted Brand Wordmark & Loading Icon Rescue
   ========================================================================== */
html[${SKIN_ATTR}][${GROUND_ATTR}="dark"][${ORIG_THEME_ATTR}="light"] aside:not([data-artifact-preview-panel]) img[alt="tyIcon"],
html[${SKIN_ATTR}][${GROUND_ATTR}="dark"] img[alt="千问"][src*="fill%3D%22black%22"],
html[${SKIN_ATTR}][${GROUND_ATTR}="dark"] img[alt="千问"][src*="fill=%22black%22"],
html[${SKIN_ATTR}][${GROUND_ATTR}="dark"] img[alt="loading"][src*="O1CN01j4EyXgdcbpD062dM"] {
  filter: invert(1) brightness(1.08);
}

html[${SKIN_ATTR}][${GROUND_ATTR}="light"][${ORIG_THEME_ATTR}="dark"] aside:not([data-artifact-preview-panel]) img[alt="tyIcon"] {
  filter: invert(1) brightness(0.18);
}

/* ==========================================================================
   6. Inputs, Dialogs, Menus & Floating Surfaces
   ========================================================================== */
html[${SKIN_ATTR}] textarea,
html[${SKIN_ATTR}] [role="textbox"] {
  color: var(--ty-text-primary);
  caret-color: var(--ty-theme-primary);
}

html[${SKIN_ATTR}] textarea::placeholder,
html[${SKIN_ATTR}] input::placeholder {
  color: var(--ty-text-caption);
}

html[${SKIN_ATTR}] [role="dialog"],
html[${SKIN_ATTR}] [role="menu"],
html[${SKIN_ATTR}] [role="listbox"],
html[${SKIN_ATTR}] [data-slot="pop-modal-content"],
html[${SKIN_ATTR}] [data-workbench-composer-panel="true"],
html[${SKIN_ATTR}] .qwtp-panel {
  backdrop-filter: blur(18px) saturate(1.3);
  -webkit-backdrop-filter: blur(18px) saturate(1.3);
}

/* ==========================================================================
   7. Standalone Native Settings Window (chrome://qianwen-settings/)
   Uses --quark-style-* + Ant Design controls (no .qwen-root / no wallpaper)
   ========================================================================== */
html[${SKIN_ATTR}][${SURFACE_ATTR}="settings"],
html[${SKIN_ATTR}][${SURFACE_ATTR}="settings"] body {
  background: ${settingSolidHex} !important;
  background-color: ${settingSolidHex} !important;
  color: var(--ty-text-primary) !important;
}

html[${SKIN_ATTR}][${SURFACE_ATTR}="settings"] .ant-select,
html[${SKIN_ATTR}][${SURFACE_ATTR}="settings"] .ant-select-selector,
html[${SKIN_ATTR}][${SURFACE_ATTR}="settings"] .ant-btn {
  background-color: ${optionRgba} !important;
  border-color: var(--ty-line-border) !important;
  color: var(--ty-text-primary) !important;
}

html[${SKIN_ATTR}][${SURFACE_ATTR}="settings"] .ant-select,
html[${SKIN_ATTR}][${SURFACE_ATTR}="settings"] .ant-select *,
html[${SKIN_ATTR}][${SURFACE_ATTR}="settings"] .ant-select-selection-item,
html[${SKIN_ATTR}][${SURFACE_ATTR}="settings"] .ant-select-content,
html[${SKIN_ATTR}][${SURFACE_ATTR}="settings"] .ant-select-arrow,
html[${SKIN_ATTR}][${SURFACE_ATTR}="settings"] .ant-btn > span {
  color: var(--ty-text-primary) !important;
  -webkit-text-fill-color: var(--ty-text-primary) !important;
}

html[${SKIN_ATTR}][${SURFACE_ATTR}="settings"] .ant-select-dropdown {
  background-color: ${popHex} !important;
  border: 1px solid var(--ty-line-border) !important;
  color: var(--ty-text-primary) !important;
}

html[${SKIN_ATTR}][${SURFACE_ATTR}="settings"] .ant-select-item {
  color: var(--ty-text-primary) !important;
}

html[${SKIN_ATTR}][${SURFACE_ATTR}="settings"] .ant-select-item-option-selected,
html[${SKIN_ATTR}][${SURFACE_ATTR}="settings"] .ant-select-item-option-active {
  background-color: ${optionHoverRgba} !important;
}

html[${SKIN_ATTR}][${SURFACE_ATTR}="settings"] .ant-switch {
  background-color: ${isDark ? rgba(secondaryTint, 0.28) : rgba('#0d1226', 0.18)} !important;
}

html[${SKIN_ATTR}][${SURFACE_ATTR}="settings"] .ant-switch.ant-switch-checked {
  background-color: var(--ty-theme-primary) !important;
}

html[${SKIN_ATTR}][${SURFACE_ATTR}="settings"] .ant-switch.ant-switch-checked .ant-switch-handle::before {
  background-color: var(--ty-text-on-inverse) !important;
}

html[${SKIN_ATTR}][${SURFACE_ATTR}="settings"] .ant-checkbox-inner {
  background-color: transparent !important;
  border-color: var(--ty-line-heavier) !important;
}

html[${SKIN_ATTR}][${SURFACE_ATTR}="settings"] .ant-checkbox-checked .ant-checkbox-inner {
  background-color: var(--ty-theme-primary) !important;
  border-color: var(--ty-theme-primary) !important;
}

html[${SKIN_ATTR}][${SURFACE_ATTR}="settings"] .ant-checkbox-checked .ant-checkbox-inner::after {
  border-color: var(--ty-text-on-inverse) !important;
}
`;
  }

  /* ---------------- Upgrade-Resilient Shell Scanner ---------------- */

  function isSolidShellColor(rgbaArr) {
    if (!rgbaArr) return false;
    const [r, g, b, a] = rgbaArr;
    if (a < 0.45) return false;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const spread = max - min;

    // Qianwen light solids: #ffffff, #f7f7f9, #f5f6f8, #f4f5f7, #fafafa
    if (r >= 234 && g >= 234 && b >= 234 && spread <= 18) {
      return true;
    }
    // Qianwen dark solids: #222222, #111112, #141416, #18181b, #000000, #1f1f24, #2c2c2c
    if (r <= 50 && g <= 50 && b <= 58 && spread <= 20) {
      return true;
    }
    // Also match active skin's solid/glass base/sidebar/card/composer/elevated colors if painted on a canvas shell
    if (activeSkin && activeSkin.tokens) {
      const isDark = activeSkin.baseGround !== 'light';
      const cardHex = activeSkin.tokens['--ty-background-card'] || '#161e3d';
      const secondaryTint = activeSkin.tokens['--ty-text-link'] || (isDark ? '#7ba3ff' : '#4a6cf7');
      const candidates = [
        activeSkin.tokens['--ty-background-base'],
        activeSkin.tokens['--ty-color-bg-base'],
        activeSkin.tokens['--ty-background-primary'],
        activeSkin.tokens['--ty-background-pc-sidebar'],
        cardHex,
        isDark ? mix(cardHex, secondaryTint, 0.86) : '#ffffff',
        isDark ? mix(cardHex, secondaryTint, 0.72) : '#ffffff'
      ];
      for (const hex of candidates) {
        const ref = parseColorToRgb(hex);
        if (
          ref &&
          Math.abs(r - ref[0]) <= 28 &&
          Math.abs(g - ref[1]) <= 28 &&
          Math.abs(b - ref[2]) <= 28
        ) {
          return true;
        }
      }
    }
    return false;
  }

  function isSkippedShellNode(el) {
    if (!el || el.nodeType !== 1) return true;
    const tag = el.tagName;
    if (
      tag === 'SCRIPT' ||
      tag === 'STYLE' ||
      tag === 'LINK' ||
      tag === 'SVG' ||
      tag === 'CANVAS' ||
      tag === 'IMG' ||
      tag === 'VIDEO' ||
      tag === 'IFRAME' ||
      tag === 'PRE' ||
      tag === 'CODE' ||
      tag === 'BUTTON' ||
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'FORM' ||
      tag === 'ARTICLE' ||
      tag === 'TABLE'
    ) {
      return true;
    }
    if (
      el.hasAttribute('data-qw-portal') ||
      el.hasAttribute('data-artifact-preview-panel') ||
      el.hasAttribute('data-workbench-composer-panel') ||
      el.hasAttribute('data-workbench-fullscreen-composer') ||
      el.hasAttribute('data-chat-input-shell') ||
      el.hasAttribute('data-work-code-block') ||
      el.hasAttribute('data-workbench-personal-board') ||
      el.hasAttribute('data-workbench-template-preview')
    ) {
      return true;
    }
    if (el.id === 'qk-markdown-react') return true;
    const slot = el.getAttribute('data-slot');
    if (slot === 'pop-modal-content' || slot === 'drawer-content') return true;
    if (
      el.classList &&
      (el.classList.contains('qwtp-panel') ||
        el.classList.contains('qwtp-content') ||
        el.classList.contains('rn-right-navigator') ||
        el.classList.contains('question-text-card') ||
        el.classList.contains('merged-question-bubble'))
    ) {
      return true;
    }
    const role = el.getAttribute('role');
    if (
      role === 'dialog' ||
      role === 'alertdialog' ||
      role === 'menu' ||
      role === 'listbox' ||
      role === 'tooltip' ||
      role === 'textbox' ||
      role === 'tablist' ||
      role === 'tab'
    ) {
      return true;
    }
    if (el.getAttribute('aria-modal') === 'true') return true;
    return false;
  }

  function clearShellLayers() {
    for (const el of taggedShells) {
      try {
        el.removeAttribute(SHELL_ATTR);
      } catch (_) {
        // Ignore detached elements.
      }
    }
    taggedShells.clear();
  }

  function softenOpaqueShells() {
    if (
      typeof document === 'undefined' ||
      typeof window === 'undefined' ||
      !activeSkin ||
      isSettingsSurface()
    ) {
      return 0;
    }
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    const rootNode =
      document.getElementById('ice-container') ||
      document.getElementById('root') ||
      document.getElementById('app') ||
      document.body;
    if (!rootNode) return 0;

    // Direct structural container scan (zero depth cap, zero BFS node starvation!)
    // Skips inside sidebars, chat input shells, markdown, code blocks, artifact panels, and modals.
    const SKIP_ANCESTOR_SEL =
      'aside, nav, [data-qw-portal], [data-chat-input-shell], [data-artifact-preview-panel], ' +
      '[data-workbench-composer-panel], [data-workbench-fullscreen-composer], [data-work-code-block], ' +
      '[data-workbench-personal-board], [data-workbench-template-preview], #qk-markdown-react, ' +
      '[data-slot="pop-modal-content"], [data-slot="drawer-content"], .qwtp-panel, .rn-right-navigator, ' +
      '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [role="tablist"]';

    const nextTagged = new Set();
    const candidates = rootNode.querySelectorAll('div, section, header, main');

    for (let i = 0; i < candidates.length; i++) {
      const el = candidates[i];
      if (isSkippedShellNode(el)) continue;
      if (el.closest(SKIP_ANCESTOR_SEL)) continue;

      const rect = el.getBoundingClientRect();
      // Fast geometric filter BEFORE getComputedStyle (keeps scan < 1ms across the entire page)
      if (rect.height < 24) continue;
      const isLeftCandidate = rect.left <= 36 && rect.width >= 160 && rect.width <= Math.max(360, vw * 0.34) && rect.height >= vh * 0.62;
      const isWideCandidate = rect.width >= vw * 0.35;
      if (!isLeftCandidate && !isWideCandidate) continue;

      const cs = window.getComputedStyle(el);
      const pos = cs.position;
      const z = parseInt(cs.zIndex, 10);
      const isFloatingPopup =
        (pos === 'fixed' || pos === 'absolute') &&
        !Number.isNaN(z) &&
        z > 20 &&
        rect.width < vw * 0.9;
      if (isFloatingPopup) continue;

      // Preserve existing layer tag on subsequent scans (once tagged "canvas", its own computed bg is now transparent!)
      const existingLayer = el.getAttribute(SHELL_ATTR);
      if (existingLayer === 'canvas' || existingLayer === 'sticky' || existingLayer === 'sidebar') {
        nextTagged.add(el);
        continue;
      }

      const hasBgImage = cs.backgroundImage && cs.backgroundImage !== 'none';
      if (hasBgImage) continue;

      const bgColor = parseColorWithAlpha(cs.backgroundColor);
      if (!isSolidShellColor(bgColor)) continue;

      const br = parseFloat(cs.borderRadius) || 0;
      const isTall = rect.height >= vh * 0.62;

      if (isLeftCandidate && el.tagName !== 'MAIN') {
        el.setAttribute(SHELL_ATTR, 'sidebar');
        nextTagged.add(el);
        continue;
      }

      // Direct wrapper tightly hugging [data-chat-input-shell="true"] inside Daily Home (#qw-chat-content)
      const isInputOuterWrapper =
        rect.width >= vw * 0.35 &&
        rect.height >= 72 &&
        rect.height <= 240 &&
        !!el.closest('#qw-chat-content') &&
        !!el.querySelector(':scope > [data-chat-input-shell="true"], :scope > div > [data-chat-input-shell="true"]');

      const isStickyHeader =
        pos === 'sticky' &&
        rect.width >= vw * 0.42 &&
        rect.height >= 24 &&
        rect.height <= 180;

      const isWideCanvas =
        isInputOuterWrapper ||
        isStickyHeader ||
        (br < 12 &&
          ((isTall && rect.width >= vw * 0.44) ||
            (rect.width >= vw * 0.50 && rect.height >= Math.min(vh * 0.28, 220))));

      if (isWideCanvas) {
        // Preserve readable frosted glass on sticky headers (e.g. Skills Plaza category bar)
        const layerType = isStickyHeader ? 'sticky' : 'canvas';
        el.setAttribute(SHELL_ATTR, layerType);
        nextTagged.add(el);
      }
    }

    // Remove stale tags ONLY on visible/detached elements; preserve tags on hidden inactive tabs (zero flicker on switch back!)
    for (const prev of taggedShells) {
      if (!nextTagged.has(prev)) {
        try {
          if (prev.isConnected) {
            const r = prev.getBoundingClientRect();
            if (r.width === 0 && r.height === 0) {
              nextTagged.add(prev);
              continue;
            }
          }
          prev.removeAttribute(SHELL_ATTR);
        } catch (_) {}
      }
    }
    taggedShells.clear();
    for (const el of nextTagged) {
      taggedShells.add(el);
    }
    return taggedShells.size;
  }

  function scheduleShellScan(delayMs = 160) {
    if (!activeSkin || isSettingsSurface()) return;
    if (shellTimer) clearTimeout(shellTimer);
    shellTimer = setTimeout(() => {
      shellTimer = 0;
      softenOpaqueShells();
    }, delayMs);
  }

  function scheduleInteractionScan() {
    scheduleShellScan(100);
    if (shellFollowupTimer) clearTimeout(shellFollowupTimer);
    shellFollowupTimer = setTimeout(() => {
      shellFollowupTimer = 0;
      softenOpaqueShells();
    }, 460);
  }

  function enforceThemeAttrs() {
    if (!activeSkin || typeof document === 'undefined') return;
    const ground = activeSkin.baseGround === 'light' ? 'light' : 'dark';
    const html = document.documentElement;
    if (html) {
      if (html.getAttribute('data-theme') !== ground) html.setAttribute('data-theme', ground);
      if (html.getAttribute('data-theme-actual') !== ground) html.setAttribute('data-theme-actual', ground);
      if (html.getAttribute('color-scheme-lock') !== ground) html.setAttribute('color-scheme-lock', ground);
    }
    const quark = document.querySelector('.quark-root');
    if (quark && quark.getAttribute('data-theme') !== ground) {
      quark.setAttribute('data-theme', ground);
    }
  }

  function startThemeAttrObserver() {
    if (typeof MutationObserver === 'undefined' || typeof document === 'undefined') return;
    const html = document.documentElement;
    if (!html || themeAttrObserver) return;
    themeAttrObserver = new MutationObserver(mutations => {
      if (!activeSkin) return;
      enforceThemeAttrs();
      for (const m of mutations) {
        if (m.attributeName === 'data-active-surface') {
          scheduleInteractionScan();
          break;
        }
      }
    });
    themeAttrObserver.observe(html, {
      attributes: true,
      attributeFilter: ['data-theme', 'data-theme-actual', 'color-scheme-lock', 'data-active-surface']
    });
  }

  function stopThemeAttrObserver() {
    if (themeAttrObserver) {
      themeAttrObserver.disconnect();
      themeAttrObserver = null;
    }
  }

  function startShellObserver() {
    if (isSettingsSurface()) return;
    if (typeof MutationObserver === 'undefined' || typeof document === 'undefined') return;
    if (!shellObserver && document.body) {
      shellObserver = new MutationObserver(mutations => {
        for (const m of mutations) {
          if (m.type === 'childList' && (m.addedNodes.length || m.removedNodes.length)) {
            scheduleShellScan();
            return;
          }
        }
      });
      shellObserver.observe(document.body, { childList: true, subtree: true });
    }
    if (typeof window !== 'undefined') {
      if (!resizeHandler) {
        resizeHandler = () => scheduleShellScan();
        window.addEventListener('resize', resizeHandler, { passive: true });
      }
      if (!clickScanHandler) {
        clickScanHandler = () => scheduleInteractionScan();
        window.addEventListener('click', clickScanHandler, { capture: true, passive: true });
      }
      if (!navScanHandler) {
        navScanHandler = () => scheduleInteractionScan();
        window.addEventListener('popstate', navScanHandler, { passive: true });
        window.addEventListener('hashchange', navScanHandler, { passive: true });
      }
    }
  }

  function stopShellObserver() {
    if (shellTimer) {
      clearTimeout(shellTimer);
      shellTimer = 0;
    }
    if (shellFollowupTimer) {
      clearTimeout(shellFollowupTimer);
      shellFollowupTimer = 0;
    }
    if (shellObserver) {
      shellObserver.disconnect();
      shellObserver = null;
    }
    if (typeof window !== 'undefined') {
      if (resizeHandler) {
        window.removeEventListener('resize', resizeHandler);
        resizeHandler = null;
      }
      if (clickScanHandler) {
        window.removeEventListener('click', clickScanHandler, { capture: true });
        clickScanHandler = null;
      }
      if (navScanHandler) {
        window.removeEventListener('popstate', navScanHandler);
        window.removeEventListener('hashchange', navScanHandler);
        navScanHandler = null;
      }
    }
  }

  /* ---------------- Public API ---------------- */

  function ensureStyleElement() {
    let style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement('style');
      style.id = STYLE_ID;
      style.setAttribute('data-qw-portal', 'style');
      (document.head || document.documentElement).appendChild(style);
    }
    return style;
  }

  function apply(skin, tuning) {
    if (typeof document === 'undefined') return;
    if (!skin || skin.id === 'native' || skin.isNative) {
      clear();
      return;
    }

    saveOriginalThemeOnce();
    activeSkin = skin;
    activeTuning = tuning || skin.defaults || {};

    const ground = skin.baseGround === 'light' ? 'light' : 'dark';
    const settingsMode = isSettingsSurface();
    const html = document.documentElement;
    if (html) {
      html.setAttribute('data-theme', ground);
      html.setAttribute('data-theme-actual', ground);
      html.setAttribute('color-scheme-lock', ground);
      html.setAttribute(SKIN_ATTR, skin.id);
      html.setAttribute(GROUND_ATTR, ground);
      html.setAttribute(ORIG_THEME_ATTR, origBootGround);
      html.setAttribute(SURFACE_ATTR, settingsMode ? 'settings' : 'main');
    }
    const quark = document.querySelector('.quark-root');
    if (quark) {
      quark.setAttribute('data-theme', ground);
      quark.setAttribute(SKIN_ATTR, skin.id);
      quark.setAttribute(GROUND_ATTR, ground);
    }

    const style = ensureStyleElement();
    style.textContent = buildRuntimeCss(skin, activeTuning);
    startThemeAttrObserver();

    if (!settingsMode) {
      // Run shell scanner immediately and keep watching SPA transitions (debounced to avoid slider storms).
      softenOpaqueShells();
      scheduleShellScan(500);
      if (shellFollowupTimer) clearTimeout(shellFollowupTimer);
      shellFollowupTimer = setTimeout(() => {
        shellFollowupTimer = 0;
        enforceThemeAttrs();
        softenOpaqueShells();
      }, 1600);
      startShellObserver();
    } else {
      stopShellObserver();
      clearShellLayers();
    }
  }

  function clear() {
    activeSkin = null;
    activeTuning = null;
    stopThemeAttrObserver();
    stopShellObserver();
    clearShellLayers();
    if (typeof document !== 'undefined') {
      const style = document.getElementById(STYLE_ID);
      if (style && style.parentNode) {
        style.parentNode.removeChild(style);
      }
    }
    restoreOriginalTheme();
  }

  root.__QWEN_SKIN_TOKEN_ENGINE__ = {
    STYLE_ID,
    apply,
    clear,
    softenOpaqueShells,
    computeContrast,
    colorUtils: {
      hexToRgb,
      rgbToHex,
      rgba,
      mix,
      relativeLuminance,
      contrastRatio,
      pickInverseText
    }
  };
})(globalThis);
