/* ==========================================================================
   Qwen Skin Studio · Semantic Token & Transparency Engine (tokenEngine.js)
   --------------------------------------------------------------------------
   Exposes `globalThis.__QWEN_SKIN_TOKEN_ENGINE__`:
   - Zero webpack hashed class names (anti-upgrade invariant)
   - Overrides `@ali/qianwen-theme` `--ty-*` semantic tokens on
     `html.qwen-root[data-qw-skin], .quark-root[data-qw-skin], :root[data-qw-skin]`
   - Preserves and cleanly restores Qianwen's original `data-theme`
   - Softens opaque full-viewport layout shells via computed-style inspection
     (`softenOpaqueShells()`) with reversible `data-qw-shell-layer` attributes
   - WCAG 2.1 contrast calculator (`computeContrast(skin, tuning)`)
   ========================================================================== */
(function (root) {
  'use strict';

  const STYLE_ID = 'qw-skin-runtime-style';
  const SHELL_ATTR = 'data-qw-shell-layer';
  const SKIN_ATTR = 'data-qw-skin';
  const GROUND_ATTR = 'data-qw-ground';

  const RADIUS_MAP = {
    sharp: { card: '10px', control: '6px' },
    balanced: { card: '16px', control: '9px' },
    soft: { card: '22px', control: '12px' }
  };

  let origThemeSaved = false;
  let origHtmlTheme = null;
  let origQuarkTheme = null;
  let activeSkin = null;
  let activeTuning = null;
  let shellObserver = null;
  let shellTimer = 0;
  let resizeHandler = null;
  const taggedShells = new Set();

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
      if (origThemeSaved) {
        if (origHtmlTheme === null) {
          html.removeAttribute('data-theme');
        } else {
          html.setAttribute('data-theme', origHtmlTheme);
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

  function buildRuntimeCss(skin, tuning) {
    const tokens = { ...(skin.tokens || {}) };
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
    const inputBg = tokens['--ty-background-input'] || cardBg;
    const popBg = tokens['--ty-background-pop'] || tokens['--ty-background-setting'] || cardBg;
    const settingBg = tokens['--ty-background-setting'] || popBg;
    const userQueryBg = tokens['--ty-background-user-query'] || cardBg;
    const areaBg = tokens['--ty-background-area'] || cardBg;

    const defaultAccent = tokens['--ty-theme-primary'] || '#e5b969';
    const accent = tuning.accent || defaultAccent;
    const accentHover = isDark ? mix(accent, '#ffffff', 0.82) : mix(accent, '#000000', 0.86);
    const accentText = isDark ? mix(accent, '#ffffff', 0.88) : accent;
    const inverseInk = pickInverseText(accent);

    // Apply live accent + WCAG inverse text back onto semantic tokens.
    tokens['--ty-theme-primary'] = accent;
    tokens['--ty-color-primary'] = accent;
    tokens['--ty-text-theme'] = accentText;
    tokens['--ty-text-on-inverse'] = inverseInk;
    tokens['--ty-background-button'] = accent;
    tokens['--ty-background-button-hover'] = accentHover;
    tokens['--ty-background-black-button'] = accent;
    tokens['--ty-line-theme'] = rgba(accent, isDark ? 0.72 : 0.62);
    tokens['--ty-background-option-on'] = rgba(accent, isDark ? 0.16 : 0.12);
    tokens['--ty-background-tag'] = rgba(accent, isDark ? 0.16 : 0.11);

    if (accent.toLowerCase() !== defaultAccent.toLowerCase()) {
      tokens['--ty-line-border'] = rgba(accent, isDark ? 0.24 : 0.18);
      tokens['--ty-line-heavier'] = rgba(accent, isDark ? 0.44 : 0.34);
      tokens['--ty-background-hover'] = rgba(accent, isDark ? 0.12 : 0.08);
    }

    // Derived glass surface RGBA values
    const sidebarRgba = rgba(sidebarBg, Math.min(0.94, surfaceOp * 0.9));
    const cardRgba = rgba(cardBg, surfaceOp);
    const inputRgba = rgba(inputBg, Math.min(0.96, surfaceOp + 0.06));
    const popRgba = rgba(popBg, Math.min(0.96, surfaceOp + 0.12));
    const settingRgba = rgba(settingBg, Math.min(0.96, surfaceOp + 0.12));
    const userMsgRgba = rgba(userQueryBg, Math.min(0.95, surfaceOp + 0.08));
    const areaRgba = rgba(areaBg, Math.max(0.28, surfaceOp * 0.55));
    const baseGlassRgba = rgba(baseBg, Math.min(0.9, surfaceOp));

    // Apply translucent glass directly to real Qianwen surface tokens so cards/sidebars
    // inherit glassmorphism automatically without touching hashed class names.
    tokens['--ty-background-pc-sidebar'] = sidebarRgba;
    tokens['--ty-background-card'] = cardRgba;
    tokens['--ty-background-answer-card'] = cardRgba;
    tokens['--ty-background-input'] = inputRgba;
    tokens['--ty-background-pop'] = popRgba;
    tokens['--ty-background-floating'] = popRgba;
    tokens['--ty-background-menu'] = popRgba;
    tokens['--ty-background-setting'] = settingRgba;
    tokens['--ty-background-user-query'] = userMsgRgba;
    tokens['--ty-background-area'] = areaRgba;
    if (!tokens['--ty-line-capsule']) {
      tokens['--ty-line-capsule'] = isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(20, 26, 56, 0.10)';
    }

    const derivedVars = {
      '--qw-base-ground': baseBg,
      '--qw-base-glass': baseGlassRgba,
      '--qw-sidebar-rgba': sidebarRgba,
      '--qw-card-rgba': cardRgba,
      '--qw-input-rgba': inputRgba,
      '--qw-pop-rgba': popRgba,
      '--qw-setting-rgba': settingRgba,
      '--qw-user-msg-rgba': userMsgRgba,
      '--qw-accent': accent,
      '--qw-accent-hover': accentHover,
      '--qw-on-accent': inverseInk,
      '--qw-btn-gradient': `linear-gradient(135deg, ${mix(accent, '#ffffff', 0.8)} 0%, ${mix(accent, '#000000', 0.82)} 100%)`,
      '--qw-btn-glow': `0 6px 22px ${rgba(accent, 0.4)}`,
      '--qw-focus-ring': `0 0 0 1px ${rgba(accent, 0.4)}, 0 14px 36px -14px ${rgba(accent, 0.42)}`,
      '--qw-surface-blur': '16px',
      '--qw-radius-card': radius.card,
      '--qw-radius-control': radius.control,
      '--qw-scrim-gradient': buildScrimGradient(baseBg, ground),
      '--qw-scrim-opacity': String(scrimOp)
    };

    const allVarLines = [];
    for (const [k, v] of Object.entries(tokens)) {
      if (k && v !== undefined && v !== null) {
        allVarLines.push(`  ${k}: ${v};`);
      }
    }
    for (const [k, v] of Object.entries(derivedVars)) {
      allVarLines.push(`  ${k}: ${v};`);
    }

    const scopeSelector = [
      `html.qwen-root[${SKIN_ATTR}]`,
      `html.qwen-root[${SKIN_ATTR}][data-theme]`,
      `.quark-root[${SKIN_ATTR}]`,
      `html[${SKIN_ATTR}]`,
      `html[${SKIN_ATTR}][data-theme]`,
      `:root[${SKIN_ATTR}]`
    ].join(',\n');

    return `/* Qwen Skin Studio Runtime Styles — Zero Hash Class Dependency */
${scopeSelector} {
  color-scheme: ${ground};
${allVarLines.join('\n')}
}

/* Transparent outer shell so the fixed backdrop wallpaper shines through cleanly */
html[${SKIN_ATTR}],
html[${SKIN_ATTR}] body,
html[${SKIN_ATTR}] #root,
html[${SKIN_ATTR}] #app,
html[${SKIN_ATTR}] main,
html[${SKIN_ATTR}] [${SHELL_ATTR}="canvas"] {
  background: transparent !important;
  background-color: transparent !important;
}

/* Keep Qianwen root above backdrop (z-index: 0) without trapping body-level modals */
html[${SKIN_ATTR}] #root,
html[${SKIN_ATTR}] #app {
  position: relative;
  z-index: 1;
}

html[${SKIN_ATTR}] body {
  color: var(--ty-text-primary);
}

/* Safe semantic glassmorphism for sidebars & navigation */
html[${SKIN_ATTR}] aside,
html[${SKIN_ATTR}] nav,
html[${SKIN_ATTR}] [${SHELL_ATTR}="sidebar"] {
  background-color: var(--qw-sidebar-rgba) !important;
  backdrop-filter: blur(var(--qw-surface-blur)) saturate(1.32);
  -webkit-backdrop-filter: blur(var(--qw-surface-blur)) saturate(1.32);
}

/* Semantic input / composer & dialog readability polish */
html[${SKIN_ATTR}] textarea,
html[${SKIN_ATTR}] [role="textbox"] {
  color: var(--ty-text-primary);
  caret-color: var(--ty-theme-primary);
}

html[${SKIN_ATTR}] textarea::placeholder,
html[${SKIN_ATTR}] input::placeholder {
  color: var(--ty-text-caption);
}

html[${SKIN_ATTR}] form {
  border-radius: var(--qw-radius-card);
}

html[${SKIN_ATTR}] form:focus-within {
  box-shadow: var(--qw-focus-ring);
}

html[${SKIN_ATTR}] [role="dialog"],
html[${SKIN_ATTR}] [role="menu"],
html[${SKIN_ATTR}] [role="listbox"] {
  backdrop-filter: blur(18px) saturate(1.3);
  -webkit-backdrop-filter: blur(18px) saturate(1.3);
}
`;
  }

  /* ---------------- Upgrade-Resilient Shell Scanner ---------------- */

  function isSolidShellColor(rgbaArr) {
    if (!rgbaArr) return false;
    const [r, g, b, a] = rgbaArr;
    if (a < 0.85) return false;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const spread = max - min;

    // Qianwen light solids: #ffffff, #f7f7f9, #f5f6f8, #f4f5f7, #fafafa
    if (r >= 234 && g >= 234 && b >= 234 && spread <= 18) {
      return true;
    }
    // Qianwen dark solids: #222222, #111112, #141416, #18181b, #000000, #1f1f24
    if (r <= 48 && g <= 48 && b <= 56 && spread <= 20) {
      return true;
    }
    // Also match active skin's solid base/sidebar color if applied to a full-bleed wrapper
    if (activeSkin && activeSkin.tokens) {
      const candidates = [
        activeSkin.tokens['--ty-background-base'],
        activeSkin.tokens['--ty-color-bg-base'],
        activeSkin.tokens['--ty-background-primary'],
        activeSkin.tokens['--ty-background-pc-sidebar']
      ];
      for (const hex of candidates) {
        const ref = parseColorToRgb(hex);
        if (
          ref &&
          Math.abs(r - ref[0]) <= 10 &&
          Math.abs(g - ref[1]) <= 10 &&
          Math.abs(b - ref[2]) <= 10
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
      tag === 'FORM'
    ) {
      return true;
    }
    if (el.hasAttribute('data-qw-portal')) return true;
    const role = el.getAttribute('role');
    if (
      role === 'dialog' ||
      role === 'alertdialog' ||
      role === 'menu' ||
      role === 'listbox' ||
      role === 'tooltip' ||
      role === 'textbox'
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
    if (typeof document === 'undefined' || typeof window === 'undefined' || !activeSkin) {
      return 0;
    }
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    const rootNode =
      document.getElementById('root') ||
      document.getElementById('app') ||
      document.body;
    if (!rootNode) return 0;

    const nextTagged = new Set();
    const queue = [{ el: rootNode, depth: 0 }];
    const MAX_DEPTH = 6;
    const MAX_NODES = 160;
    let visited = 0;

    while (queue.length && visited < MAX_NODES) {
      const { el, depth } = queue.shift();
      visited++;
      if (isSkippedShellNode(el)) continue;

      if (depth > 0) {
        const rect = el.getBoundingClientRect();
        if (rect.width >= 150 && rect.height >= Math.min(240, vh * 0.45)) {
          const cs = window.getComputedStyle(el);
          const pos = cs.position;
          const z = parseInt(cs.zIndex, 10);
          const isFloatingPopup =
            (pos === 'fixed' || pos === 'absolute') &&
            !Number.isNaN(z) &&
            z > 20 &&
            rect.width < vw * 0.9;

          if (!isFloatingPopup) {
            const bgColor = parseColorWithAlpha(cs.backgroundColor);
            const hasBgImage = cs.backgroundImage && cs.backgroundImage !== 'none';
            if (!hasBgImage && isSolidShellColor(bgColor)) {
              const isTall = rect.height >= vh * 0.62;
              const isSidebarBand =
                isTall &&
                rect.width >= 160 &&
                rect.width <= Math.max(360, vw * 0.34) &&
                (rect.left <= 36 || rect.right >= vw - 36);
              const isCanvasBand = isTall && rect.width >= vw * 0.44;

              if (isSidebarBand && el.tagName !== 'MAIN') {
                el.setAttribute(SHELL_ATTR, 'sidebar');
                nextTagged.add(el);
              } else if (isCanvasBand && el.tagName !== 'ASIDE' && el.tagName !== 'NAV') {
                el.setAttribute(SHELL_ATTR, 'canvas');
                nextTagged.add(el);
              }
            }
          }
        }
      }

      if (depth < MAX_DEPTH && el.children && el.children.length) {
        const limit = Math.min(el.children.length, 24);
        for (let i = 0; i < limit; i++) {
          queue.push({ el: el.children[i], depth: depth + 1 });
        }
      }
    }

    // Remove stale tags on elements that changed role/size or unmounted
    for (const prev of taggedShells) {
      if (!nextTagged.has(prev)) {
        try {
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

  function scheduleShellScan() {
    if (!activeSkin) return;
    if (shellTimer) clearTimeout(shellTimer);
    shellTimer = setTimeout(() => {
      shellTimer = 0;
      softenOpaqueShells();
    }, 260);
  }

  function startShellObserver() {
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
    if (!resizeHandler && typeof window !== 'undefined') {
      resizeHandler = () => scheduleShellScan();
      window.addEventListener('resize', resizeHandler, { passive: true });
    }
  }

  function stopShellObserver() {
    if (shellTimer) {
      clearTimeout(shellTimer);
      shellTimer = 0;
    }
    if (shellObserver) {
      shellObserver.disconnect();
      shellObserver = null;
    }
    if (resizeHandler && typeof window !== 'undefined') {
      window.removeEventListener('resize', resizeHandler);
      resizeHandler = null;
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
    const html = document.documentElement;
    if (html) {
      html.setAttribute('data-theme', ground);
      html.setAttribute(SKIN_ATTR, skin.id);
      html.setAttribute(GROUND_ATTR, ground);
    }
    const quark = document.querySelector('.quark-root');
    if (quark) {
      quark.setAttribute('data-theme', ground);
      quark.setAttribute(SKIN_ATTR, skin.id);
      quark.setAttribute(GROUND_ATTR, ground);
    }

    const style = ensureStyleElement();
    style.textContent = buildRuntimeCss(skin, activeTuning);

    // Run shell scanner immediately and keep watching SPA transitions.
    softenOpaqueShells();
    setTimeout(() => softenOpaqueShells(), 600);
    startShellObserver();
  }

  function clear() {
    activeSkin = null;
    activeTuning = null;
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
