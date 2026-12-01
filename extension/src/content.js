/* ==========================================================================
   Qwen Skin Studio · Content Script Orchestrator (content.js)
   --------------------------------------------------------------------------
   Responsibilities:
   1. Honor emergency URL kill switch (`?qw-skin=off`)
   2. Load bundled skin catalog from `skins/index.json` (with built-in fallback)
   3. Expose `globalThis.__QWEN_SKIN_RUNTIME__` matching docs/PLUGIN_CONTRACT.md
   4. Apply semantic tokens + Shadow DOM visual backdrop + interactive effects
   5. Mount `__QWEN_SKIN_SETTINGS_PANEL__` & `__QWEN_SKIN_SETTINGS_HOOK__`
   6. Play fullscreen intro on boot according to `introFrequency`
   7. Listen for MV3 messages (`QW_OPEN_SETTINGS`, `QW_PLAY_INTRO`,
      `QW_SETTINGS_CHANGED`, `QW_GET_STATE`), storage changes, `⌘⇧K`, and `⌘⇧0`
   ========================================================================== */
(function (root) {
  'use strict';

  // Prevent duplicate initialization.
  if (root.__QWEN_SKIN_RUNTIME__) return;

  // Safe kill switch: appending `?qw-skin=off` bypasses all skin injection cleanly.
  function hasKillSwitch() {
    try {
      if (typeof location === 'undefined') return false;
      const search = String(location.search || '');
      if (search.includes('qw-skin=off')) return true;
      const params = new URLSearchParams(search);
      return params.get('qw-skin') === 'off';
    } catch (_) {
      return false;
    }
  }

  if (hasKillSwitch()) {
    return;
  }

  const STORAGE = root.__QWEN_SKIN_STORAGE__;
  const TOKEN_ENGINE = root.__QWEN_SKIN_TOKEN_ENGINE__;
  const BACKDROP = root.__QWEN_SKIN_BACKDROP__;

  /* ---------------- Bundled Fallback Catalog ---------------- */

  const NATIVE_SKIN = Object.freeze({
    schemaVersion: 1,
    id: 'native',
    order: 999,
    isNative: true,
    name: '原版千问',
    subtitle: '官方默认界面',
    badge: '原版',
    baseGround: 'light',
    description: '关闭换肤效果，100% 恢复千问原生界面与配色。',
    assets: {},
    intro: null,
    defaults: {
      wpOpacity: 0,
      wpBlur: 0,
      surfaceOpacity: 1,
      scrimOpacity: 0,
      wpPosX: 50,
      radiusStyle: 'soft',
      mascotMode: 'none',
      mascotOpacity: 0,
      particles: false,
      clickEffects: false,
      parallax: false
    },
    particleTheme: null,
    tokens: {
      '--ty-theme-primary': '#426eff',
      '--ty-color-primary': '#426eff',
      '--ty-background-base': '#ffffff',
      '--ty-background-pc-sidebar': '#f5f6f8',
      '--ty-background-card': '#ffffff',
      '--ty-background-input': '#ffffff',
      '--ty-text-primary': '#1f2329',
      '--ty-text-secondary': '#555b66',
      '--ty-text-caption': '#8e95a3',
      '--ty-text-on-inverse': '#ffffff'
    },
    accentPresets: ['#426eff'],
    mascotLines: []
  });

  const FALLBACK_SKIN_01 = {
    schemaVersion: 1,
    id: 'porcelain-starlight',
    order: 1,
    name: '青花星穹',
    subtitle: '蓝金国风 · 暗色旗舰',
    badge: '首套主打',
    baseGround: 'dark',
    description:
      '深靛青花星穹 × 鎏金折扇微光，左侧星夜柔和承托文字，千问大小姐优雅执扇陪伴右侧。',
    assets: {
      wallpaper: 'skins/01-porcelain-starlight/assets/wallpaper.jpg',
      introPortrait: 'skins/01-porcelain-starlight/assets/intro-portrait.png',
      mascotChibi: 'skins/01-porcelain-starlight/assets/mascot-chibi.png',
      mascotFullbody: 'skins/01-porcelain-starlight/assets/mascot-fullbody.png'
    },
    intro: {
      style: 'porcelain-starlight',
      kicker: 'LADY QWEN · PORCELAIN STARLIGHT',
      title: '青花星穹 · 执扇启卷',
      line: '「千问大小姐已就位，今天想一起完成什么大作呢？」'
    },
    defaults: {
      wpOpacity: 0.86,
      wpBlur: 0,
      surfaceOpacity: 0.8,
      scrimOpacity: 0.72,
      wpPosX: 82,
      radiusStyle: 'soft',
      mascotMode: 'none',
      mascotOpacity: 0.9,
      particles: true,
      clickEffects: true,
      parallax: true
    },
    particleTheme: {
      type: 'stardust',
      colors: ['#e5b969', '#8eb4ff', '#ffffff'],
      count: 32
    },
    tokens: {
      '--ty-theme-primary': '#e5b969',
      '--ty-color-primary': '#e5b969',
      '--ty-text-theme': '#e5b969',
      '--ty-background-base': '#0e1224',
      '--ty-color-bg-base': '#0e1224',
      '--ty-background-primary': '#0e1224',
      '--ty-background-pc-sidebar': '#090c1a',
      '--ty-background-card': '#161e3d',
      '--ty-background-answer-card': '#161e3d',
      '--ty-background-input': '#141c3a',
      '--ty-background-pop': '#151d3a',
      '--ty-background-capsule': '#1a2346',
      '--ty-background-setting': '#11162c',
      '--ty-background-user-query': '#222d5a',
      '--ty-background-button': '#e5b969',
      '--ty-background-button-hover': '#f0ca7f',
      '--ty-background-black-button': '#e5b969',
      '--ty-text-primary': '#f4f6ff',
      '--ty-text-line-base': '#f4f6ff',
      '--ty-color-text-line': '#f4f6ff',
      '--ty-text-secondary': '#c4cee8',
      '--ty-text-caption': '#94a2c7',
      '--ty-text-on-inverse': '#101426',
      '--ty-line-border': 'rgba(229, 185, 105, 0.24)',
      '--ty-line-heavier': 'rgba(229, 185, 105, 0.44)',
      '--ty-line-theme': 'rgba(229, 185, 105, 0.72)',
      '--ty-background-option-on': 'rgba(229, 185, 105, 0.16)',
      '--ty-background-tag': 'rgba(229, 185, 105, 0.16)',
      '--ty-background-hover': 'rgba(123, 163, 255, 0.12)'
    },
    accentPresets: ['#e5b969', '#7ba3ff', '#9c8cff', '#5cd6d0', '#f4a27e'],
    mascotLines: [
      '星穹已点亮，需要大小姐帮你写代码吗？',
      '放心交给我吧，千问帮我，事半功倍～',
      '按 ⌘⇧K 可以随时打开皮肤与开场动画设置哦 ✨'
    ]
  };

  /* ---------------- Runtime State ---------------- */

  let catalog = [FALLBACK_SKIN_01, NATIVE_SKIN];
  let defaultSkinId = 'porcelain-starlight';
  let settings = STORAGE ? STORAGE.loadSettingsSync() : {
    enabled: true,
    activeSkinId: 'porcelain-starlight',
    introEnabled: true,
    introFrequency: 'session',
    clickEffects: true,
    particlesEnabled: true,
    parallaxEnabled: true,
    showEntryButton: true,
    perSkinOverrides: {}
  };
  let settingsPanelOpen = false;
  const listeners = new Set();

  /* ---------------- Helpers ---------------- */

  function resolveAssetUrl(path) {
    if (!path || typeof path !== 'string') return '';
    const trimmed = path.trim();
    if (!trimmed) return '';
    if (/^(https?:|data:|blob:|chrome-extension:|moz-extension:)/i.test(trimmed)) {
      return trimmed;
    }
    const clean = trimmed.replace(/^\.?\//, '');
    try {
      if (
        typeof chrome !== 'undefined' &&
        chrome &&
        chrome.runtime &&
        typeof chrome.runtime.getURL === 'function'
      ) {
        return chrome.runtime.getURL(clean);
      }
    } catch (_) {
      // Fall back to relative path in non-extension preview/test environments.
    }
    return clean;
  }

  function cloneSettings(s) {
    return STORAGE ? STORAGE.normalizeSettings(s) : JSON.parse(JSON.stringify(s));
  }

  function findSkinById(skinId) {
    if (!skinId) return null;
    return catalog.find(item => item.id === skinId) || null;
  }

  function getActiveSkin() {
    if (!settings.enabled || settings.activeSkinId === 'native') {
      return NATIVE_SKIN;
    }
    return findSkinById(settings.activeSkinId) || findSkinById(defaultSkinId) || catalog[0] || NATIVE_SKIN;
  }

  function getEffectiveTuning(skinOrId) {
    const skin = typeof skinOrId === 'string' ? findSkinById(skinOrId) : skinOrId;
    if (!skin) {
      return {
        wpOpacity: 0.86,
        wpBlur: 0,
        surfaceOpacity: 0.8,
        scrimOpacity: 0.72,
        wpPosX: 82,
        radiusStyle: 'soft',
        mascotMode: 'none',
        mascotOpacity: 0.9,
        accent: '#e5b969'
      };
    }
    const defaults = skin.defaults || {};
    const defaultAccent = (skin.tokens && skin.tokens['--ty-theme-primary']) || '#e5b969';
    const override = (settings.perSkinOverrides && settings.perSkinOverrides[skin.id]) || {};
    return {
      ...defaults,
      accent: defaultAccent,
      ...override
    };
  }

  function notifySubscribers() {
    const snapshot = {
      settings: cloneSettings(settings),
      activeSkin: getActiveSkin(),
      catalog: catalog.slice()
    };
    for (const fn of listeners) {
      try {
        fn(snapshot);
      } catch (_) {
        // Isolate listener errors so one faulty UI hook never breaks runtime.
      }
    }
  }

  function applyCurrentState() {
    const activeSkin = getActiveSkin();
    if (!settings.enabled || !activeSkin || activeSkin.id === 'native' || activeSkin.isNative) {
      if (TOKEN_ENGINE) TOKEN_ENGINE.clear();
      if (BACKDROP) BACKDROP.disable();
      return;
    }
    const tuning = getEffectiveTuning(activeSkin);
    if (TOKEN_ENGINE) TOKEN_ENGINE.apply(activeSkin, tuning);
    if (BACKDROP) BACKDROP.apply(activeSkin, tuning, settings, resolveAssetUrl);
  }

  function showToast(message) {
    if (typeof document === 'undefined' || !message) return;
    const hostId = 'qw-skin-toast-host';
    let host = document.getElementById(hostId);
    if (!host) {
      host = document.createElement('div');
      host.id = hostId;
      host.setAttribute('data-qw-portal', 'toast');
      host.style.cssText =
        'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:2147483647;pointer-events:none;';
      (document.documentElement || document.body).appendChild(host);
    }
    if (typeof host.attachShadow !== 'function' && !host.shadowRoot) return;
    const shadow = host.shadowRoot || host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        .qw-toast {
          padding: 10px 16px;
          border-radius: 999px;
          background: rgba(14, 18, 36, 0.94);
          color: #f4f6ff;
          border: 1px solid rgba(229, 185, 105, 0.42);
          box-shadow: 0 14px 36px rgba(0, 0, 0, 0.45);
          font: 500 13px/1.4 -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif;
          backdrop-filter: blur(14px);
          animation: qw-toast-in 0.24s cubic-bezier(.16,1,.3,1);
          white-space: nowrap;
        }
        @keyframes qw-toast-in {
          from { opacity: 0; transform: translateY(8px) scale(0.96); }
          to { opacity: 1; transform: none; }
        }
      </style>
      <div class="qw-toast" role="status"></div>
    `;
    shadow.querySelector('.qw-toast').textContent = message;
    clearTimeout(host._qwTimer);
    host._qwTimer = setTimeout(() => {
      if (host && host.parentNode) host.parentNode.removeChild(host);
    }, 3200);
  }

  /* ---------------- Catalog Loader ---------------- */

  async function loadCatalog() {
    try {
      const url = resolveAssetUrl('skins/index.json');
      if (!url) return catalog;
      const resp = await fetch(url);
      if (!resp.ok) return catalog;
      const data = await resp.json();
      if (data && Array.isArray(data.skins) && data.skins.length > 0) {
        const bundled = data.skins
          .filter(s => s && s.id && s.id !== 'native')
          .sort((a, b) => (a.order || 99) - (b.order || 99));
        if (bundled.length > 0) {
          defaultSkinId = data.defaultSkinId || bundled[0].id;
          catalog = [...bundled, NATIVE_SKIN];
        }
      }
    } catch (_) {
      // Retain built-in fallback catalog seamlessly.
    }
    return catalog;
  }

  /* ---------------- Panel Control Wrappers ---------------- */

  function getSettingsPanel() {
    return root.__QWEN_SKIN_SETTINGS_PANEL__ || null;
  }

  function openSettings() {
    const panel = getSettingsPanel();
    settingsPanelOpen = true;
    if (panel && typeof panel.open === 'function') {
      panel.open();
    }
  }

  function closeSettings() {
    const panel = getSettingsPanel();
    settingsPanelOpen = false;
    if (panel && typeof panel.close === 'function') {
      panel.close();
    }
  }

  function toggleSettings() {
    const panel = getSettingsPanel();
    if (panel && typeof panel.toggle === 'function') {
      settingsPanelOpen = !settingsPanelOpen;
      panel.toggle();
      return;
    }
    if (settingsPanelOpen) {
      closeSettings();
    } else {
      openSettings();
    }
  }

  /* ---------------- Public Runtime API (PLUGIN_CONTRACT.md) ---------------- */

  const runtime = {
    getCatalog() {
      return catalog.slice();
    },

    getSettings() {
      return cloneSettings(settings);
    },

    getActiveSkin() {
      return getActiveSkin();
    },

    getEffectiveTuning(skin) {
      return getEffectiveTuning(skin);
    },

    async updateSettings(partial) {
      const patch = partial && typeof partial === 'object' ? partial : {};
      const merged = {
        ...settings,
        ...patch,
        perSkinOverrides:
          patch.perSkinOverrides !== undefined
            ? patch.perSkinOverrides
            : settings.perSkinOverrides
      };
      settings = STORAGE ? await STORAGE.saveSettings(merged) : cloneSettings(merged);
      applyCurrentState();
      notifySubscribers();
      return cloneSettings(settings);
    },

    async setSkinOverride(skinId, key, value) {
      if (!skinId || !key) return cloneSettings(settings);
      const nextOverrides = { ...(settings.perSkinOverrides || {}) };
      nextOverrides[skinId] = {
        ...(nextOverrides[skinId] || {}),
        [key]: value
      };
      return runtime.updateSettings({ perSkinOverrides: nextOverrides });
    },

    async resetSkinOverrides(skinId) {
      if (!skinId) return cloneSettings(settings);
      const nextOverrides = { ...(settings.perSkinOverrides || {}) };
      delete nextOverrides[skinId];
      return runtime.updateSettings({ perSkinOverrides: nextOverrides });
    },

    playIntro(skinId) {
      if (skinId === 'native') return;
      let target = skinId ? findSkinById(skinId) : getActiveSkin();
      if (!target || target.id === 'native' || !target.intro) {
        if (skinId) return;
        // Fallback to first non-native skin with an intro when replaying while disabled/native.
        target = catalog.find(s => !s.isNative && s.intro) || null;
      }
      if (!target || !target.intro || !BACKDROP) return;
      closeSettings();
      BACKDROP.playIntro(target, resolveAssetUrl);
    },

    openSettings,
    closeSettings,
    toggleSettings,

    async emergencyDisable() {
      closeSettings();
      if (BACKDROP) BACKDROP.stopIntro();
      await runtime.updateSettings({ enabled: false });
      if (TOKEN_ENGINE) TOKEN_ENGINE.clear();
      if (BACKDROP) BACKDROP.disable();
      showToast('已一键回退原版千问（按 ⌘⇧K 可随时重新开启皮肤）');
    },

    subscribe(listener) {
      if (typeof listener !== 'function') return function noop() {};
      listeners.add(listener);
      return function unsubscribe() {
        listeners.delete(listener);
      };
    },

    computeContrast(skin, tuning) {
      const targetSkin = typeof skin === 'string' ? findSkinById(skin) : skin || getActiveSkin();
      const targetTuning = tuning || getEffectiveTuning(targetSkin);
      if (TOKEN_ENGINE && typeof TOKEN_ENGINE.computeContrast === 'function') {
        return TOKEN_ENGINE.computeContrast(targetSkin, targetTuning);
      }
      return { primary: 12, secondary: 7, button: 7 };
    },

    exportSkinJson(skinId) {
      const target =
        (skinId ? findSkinById(skinId) : getActiveSkin()) ||
        catalog.find(s => !s.isNative) ||
        FALLBACK_SKIN_01;
      const tuning = getEffectiveTuning(target);
      const accent = tuning.accent || (target.tokens && target.tokens['--ty-theme-primary']) || '#e5b969';
      const inverseInk =
        TOKEN_ENGINE && TOKEN_ENGINE.colorUtils
          ? TOKEN_ENGINE.colorUtils.pickInverseText(accent)
          : '#101426';

      const payload = {
        schemaVersion: target.schemaVersion || 1,
        id: target.id,
        order: target.order || 1,
        name: target.name,
        subtitle: target.subtitle,
        badge: target.badge,
        baseGround: target.baseGround || 'dark',
        description: target.description || '',
        assets: { ...(target.assets || {}) },
        intro: target.intro ? { ...target.intro } : null,
        defaults: {
          ...(target.defaults || {}),
          wpOpacity: tuning.wpOpacity,
          wpBlur: tuning.wpBlur,
          surfaceOpacity: tuning.surfaceOpacity,
          scrimOpacity: tuning.scrimOpacity,
          wpPosX: tuning.wpPosX,
          radiusStyle: tuning.radiusStyle,
          mascotMode: tuning.mascotMode,
          mascotOpacity: tuning.mascotOpacity,
          particles: settings.particlesEnabled,
          clickEffects: settings.clickEffects,
          parallax: settings.parallaxEnabled
        },
        particleTheme: target.particleTheme ? { ...target.particleTheme } : null,
        tokens: {
          ...(target.tokens || {}),
          '--ty-theme-primary': accent,
          '--ty-color-primary': accent,
          '--ty-background-button': accent,
          '--ty-text-on-inverse': inverseInk
        },
        accentPresets: Array.isArray(target.accentPresets) ? target.accentPresets.slice() : [accent],
        mascotLines: Array.isArray(target.mascotLines) ? target.mascotLines.slice() : []
      };
      return JSON.stringify(payload, null, 2);
    },

    resolveAssetUrl
  };

  root.__QWEN_SKIN_RUNTIME__ = runtime;

  /* ---------------- External Sync, Messages & Shortcuts ---------------- */

  function applyExternalSettings(nextRaw) {
    settings = STORAGE ? STORAGE.normalizeSettings(nextRaw) : cloneSettings(nextRaw);
    applyCurrentState();
    notifySubscribers();
  }

  if (STORAGE && typeof STORAGE.onStorageChanged === 'function') {
    STORAGE.onStorageChanged(nextSettings => {
      applyExternalSettings(nextSettings);
    });
  }

  if (typeof chrome !== 'undefined' && chrome && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (!message || typeof message !== 'object') return false;
      switch (message.type) {
        case 'QW_OPEN_SETTINGS':
          runtime.openSettings();
          sendResponse({ ok: true });
          return false;
        case 'QW_TOGGLE_SETTINGS':
          runtime.toggleSettings();
          sendResponse({ ok: true });
          return false;
        case 'QW_PLAY_INTRO':
          runtime.playIntro(message.skinId);
          sendResponse({ ok: true });
          return false;
        case 'QW_SETTINGS_CHANGED':
          if (message.settings) {
            applyExternalSettings(message.settings);
            sendResponse({ ok: true });
            return false;
          }
          if (STORAGE) {
            STORAGE.loadSettings().then(loaded => {
              applyExternalSettings(loaded);
              sendResponse({ ok: true });
            });
            return true;
          }
          sendResponse({ ok: true });
          return false;
        case 'QW_GET_STATE': {
          const active = getActiveSkin();
          sendResponse({
            ok: true,
            settings: runtime.getSettings(),
            activeSkin: active
              ? {
                  id: active.id,
                  order: active.order,
                  name: active.name,
                  subtitle: active.subtitle,
                  badge: active.badge,
                  isNative: !!active.isNative
                }
              : null
          });
          return false;
        }
        default:
          return false;
      }
    });
  }

  // Global keyboard shortcuts: ⌘⇧K / Ctrl+Shift+K (toggle settings), ⌘⇧0 / Ctrl+Shift+0 (emergency disable)
  if (typeof window !== 'undefined') {
    window.addEventListener(
      'keydown',
      e => {
        if (!(e.metaKey || e.ctrlKey) || !e.shiftKey || e.altKey) return;
        const key = String(e.key || '').toLowerCase();
        if (key === 'k') {
          e.preventDefault();
          e.stopPropagation();
          runtime.toggleSettings();
        } else if (key === '0' || e.code === 'Digit0') {
          e.preventDefault();
          e.stopPropagation();
          runtime.emergencyDisable();
        }
      },
      true
    );
  }

  /* ---------------- Boot Sequence ---------------- */

  function mountUiModules() {
    const panel = root.__QWEN_SKIN_SETTINGS_PANEL__;
    if (panel) {
      if (typeof panel.mount === 'function') panel.mount(runtime);
      else if (typeof panel.init === 'function') panel.init(runtime);
    }

    const hook = root.__QWEN_SKIN_SETTINGS_HOOK__;
    if (hook) {
      if (typeof hook.mount === 'function') hook.mount(runtime);
      else if (typeof hook.init === 'function') hook.init(runtime);
    }
  }

  async function boot() {
    // Immediate zero-latency pass from localStorage mirror (anti-FOUC)
    applyCurrentState();

    // Load bundled catalog + authoritative chrome.storage.local settings
    const [, loadedSettings] = await Promise.all([
      loadCatalog(),
      STORAGE ? STORAGE.loadSettings() : Promise.resolve(settings)
    ]);

    settings = loadedSettings;

    // Validate activeSkinId against loaded catalog
    if (settings.activeSkinId !== 'native' && !findSkinById(settings.activeSkinId)) {
      settings.activeSkinId = defaultSkinId;
    }

    applyCurrentState();
    mountUiModules();
    notifySubscribers();

    // Trigger fullscreen intro if eligible on boot
    const activeSkin = getActiveSkin();
    if (
      STORAGE &&
      STORAGE.shouldPlayIntroOnBoot(settings) &&
      activeSkin &&
      !activeSkin.isNative &&
      activeSkin.intro
    ) {
      STORAGE.markIntroPlayed(settings);
      runtime.playIntro(activeSkin.id);
    }
  }

  boot();
})(globalThis);
