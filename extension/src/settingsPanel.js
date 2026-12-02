/* ==========================================================================
   千问皮肤插件 · settingsPanel.js
   100% Shadow-DOM 隔离的「外观与皮肤设置中心」模态面板
   挂载契约：globalThis.__QWEN_SKIN_SETTINGS_PANEL__ = { mount(runtime), open(), close(), toggle(), sync() }
   ========================================================================== */
(function () {
  'use strict';

  const HOST_ID = 'qw-skin-settings-host';
  const Z_INDEX = 2147483645;
  const IS_MAC = typeof navigator !== 'undefined' && /mac|iphone|ipad|ipod/i.test(navigator.platform || navigator.userAgent || '');
  const IS_WIN = typeof navigator !== 'undefined' && /win/i.test(navigator.platform || navigator.userAgent || '');
  // 桌面端（CDP 注入）才有本地文件与后台守护可删；网页版扩展只清页面与本地缓存
  const isDesktopCdp = () => !!(typeof globalThis !== 'undefined' && globalThis.__QWEN_SKIN_CDP_MODE__);
  const UNINSTALL_CMD = IS_MAC
    ? 'bash ~/.qianwen-skins/uninstall-qianwen-skin.command'
    : IS_WIN
      ? 'cmd /c "%USERPROFILE%\\.qianwen-skins\\uninstall-qianwen-skin.bat"'
      : 'bash ~/.qianwen-skins/uninstall-qianwen-skin.sh';

  const FALLBACK_ACCENTS = ['#e5b969', '#7ba3ff', '#9c8cff', '#5cd6d0', '#f4a27e'];

  const ICONS = {
    emblem: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.2c4.9 0 8.8 3.9 8.8 8.8 0 1.4-.3 2.7-.9 3.9L12 12.6l-7.9 3.3A8.7 8.7 0 0 1 3.2 12c0-4.9 3.9-8.8 8.8-8.8Z"/><path d="M12 3.2v9.4M7.2 5.4 12 12.6M16.8 5.4 12 12.6"/><circle cx="12" cy="18.2" r="1.4" fill="currentColor" stroke="none"/></svg>',
    skins: '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3.5" width="6" height="6" rx="1.6"/><rect x="11" y="3.5" width="6" height="6" rx="1.6"/><rect x="3" y="11" width="6" height="6" rx="1.6"/><path d="M14 11.5v5M11.5 14h5"/></svg>',
    motion: '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="m10 2.8 1.55 4.25 4.25 1.55-4.25 1.55L10 14.4l-1.55-4.25L4.2 8.6l4.25-1.55L10 2.8Z"/><path d="M15.4 13.4v3.2M13.8 15h3.2M4.6 13.6v2.2M3.5 14.7h2.2"/></svg>',
    tuning: '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 5.5h7.5m3.5 0h2M3.5 10h2.5m3.5 0h7M3.5 14.5h9.5m3.5 0h0"/><circle cx="12.8" cy="5.5" r="1.8"/><circle cx="7.8" cy="10" r="1.8"/><circle cx="14.5" cy="14.5" r="1.8"/></svg>',
    safety: '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2.7 16 5.1v4.7c0 3.7-2.55 6.3-6 7.5-3.45-1.2-6-3.8-6-7.5V5.1L10 2.7Z"/><path d="m7.5 10.1 1.75 1.75 3.45-3.55"/></svg>',
    close: '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="m5.2 5.2 9.6 9.6m0-9.6-9.6 9.6"/></svg>',
    play: '<svg viewBox="0 0 20 20" width="14" height="14" fill="currentColor"><path d="M5.8 4.1a.9.9 0 0 1 1.36-.77l8.5 5.1a.9.9 0 0 1 0 1.54l-8.5 5.1A.9.9 0 0 1 5.8 14.3V4.1Z"/></svg>',
    check: '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="m3.5 8.3 2.9 2.9 6.1-6.2"/></svg>',
    reset: '<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4.2 8.2A6.2 6.2 0 1 1 5.6 14"/><path d="M4.2 4.3v3.9h3.9"/></svg>',
    download: '<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3.6v8.6m0 0-3.2-3.2M10 12.2l3.2-3.2"/><path d="M4 14.2v1.3a1.5 1.5 0 0 0 1.5 1.5h9a1.5 1.5 0 0 0 1.5-1.5v-1.3"/></svg>',
    plus: '<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M10 4.2v11.6M4.2 10h11.6"/></svg>',
    pipette: '<svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="m14.8 3.6 1.6 1.6a1.4 1.4 0 0 1 0 2L14 9.6l.8.8-1 1-1.2-1.2-4.8 4.8a2.2 2.2 0 0 1-1.1.6l-2.4.5.5-2.4c.1-.4.3-.8.6-1.1l4.8-4.8-1.2-1.2 1-1 .8.8 2.4-2.4a1.4 1.4 0 0 1 2 0Z"/></svg>',
    shield: '<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2.8 15.8 5v4.6c0 3.5-2.4 6.1-5.8 7.3-3.4-1.2-5.8-3.8-5.8-7.3V5L10 2.8Z"/></svg>',
    layers: '<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="m10 3.2 7 3.8-7 3.8-7-3.8 7-3.8Z"/><path d="m3 10.6 7 3.8 7-3.8M3 14.1 10 17.8l7-3.7"/></svg>',
    code: '<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="m7 6.5-3.5 3.5L7 13.5M13 6.5l3.5 3.5-3.5 3.5M11.2 4.5 8.8 15.5"/></svg>',
    power: '<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round"><path d="M10 3.2v6"/><path d="M6.2 5.7a5.8 5.8 0 1 0 7.6 0"/></svg>',
    copy: '<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="7" width="9.5" height="9.5" rx="2"/><path d="M13 7V5.2A1.7 1.7 0 0 0 11.3 3.5H5.2A1.7 1.7 0 0 0 3.5 5.2v6.1A1.7 1.7 0 0 0 5.2 13H7"/></svg>',
    upload: '<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13.4V4.8m0 0-3.2 3.2M10 4.8l3.2 3.2"/><path d="M4 13.8v1.4a1.5 1.5 0 0 0 1.5 1.5h9a1.5 1.5 0 0 0 1.5-1.5v-1.4"/></svg>',
    trash: '<svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4.2 5.8h11.6M8.2 5.8V4.3c0-.5.4-.8.9-.8h1.8c.5 0 .9.3.9.8v1.5M6.2 5.8l.7 9.6c.1.7.6 1.2 1.3 1.2h3.6c.7 0 1.2-.5 1.3-1.2l.7-9.6"/></svg>',
    pack: '<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m10 2.8 6.5 3.6v7.2L10 17.2l-6.5-3.6V6.4L10 2.8Z"/><path d="m3.5 6.4 6.5 3.6 6.5-3.6M10 10v7.2"/></svg>',
    warn: '<svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3.4 17 15.8H3L10 3.4Z"/><path d="M10 8.2v3.6M10 13.9h.01"/></svg>',
    image: '<svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="14" height="12" rx="2"/><circle cx="7.5" cy="8.2" r="1.2"/><path d="m17 13.2-3.6-3.4-4.2 4-2.2-2L3 15"/></svg>'
  };

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function isNativeSkin(skin) {
    if (!skin) return true;
    return skin.id === 'native' || skin.id === 'native-light' || skin.isNative === true;
  }

  function toPercent(value, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    if (n >= 0 && n <= 1) return Math.round(n * 100);
    return Math.round(n);
  }

  function clamp(num, min, max) {
    return Math.min(max, Math.max(min, num));
  }

  function normalizeHex(hex, fallback) {
    if (typeof hex !== 'string') return fallback;
    const cleaned = hex.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) return cleaned.toLowerCase();
    if (/^#[0-9a-fA-F]{3}$/.test(cleaned)) {
      return (
        '#' +
        cleaned[1] + cleaned[1] +
        cleaned[2] + cleaned[2] +
        cleaned[3] + cleaned[3]
      ).toLowerCase();
    }
    return fallback;
  }

  function formatSkinCode(skin, index) {
    if (isNativeSkin(skin)) return '原版';
    if (typeof skin.order === 'number' && Number.isFinite(skin.order)) {
      return String(skin.order).padStart(2, '0');
    }
    if (skin.code) return String(skin.code);
    return String(index + 1).padStart(2, '0');
  }

  const PANEL_CSS = `
    :host {
      all: initial;
      position: fixed !important;
      inset: 0 !important;
      z-index: ${Z_INDEX} !important;
      pointer-events: none !important;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Segoe UI", sans-serif;
      color: #f4f6ff;
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
    }

    :host([data-open="true"]) {
      pointer-events: auto !important;
    }

    *, *::before, *::after {
      box-sizing: border-box;
    }

    .qw-overlay {
      --gold: #e5b969;
      --gold-bright: #f3d28f;
      --gold-soft: rgba(229, 185, 105, 0.16);
      --gold-line: rgba(229, 185, 105, 0.24);
      --gold-line-strong: rgba(229, 185, 105, 0.48);
      --bg-deep: #090d1c;
      --bg-panel: rgba(13, 18, 38, 0.94);
      --bg-card: rgba(20, 27, 54, 0.66);
      --bg-card-hover: rgba(26, 35, 68, 0.82);
      --bg-elev: rgba(28, 38, 74, 0.78);
      --text-1: #f4f6ff;
      --text-2: #c2cce6;
      --text-3: #8c99be;
      --ok: #5cd6a6;
      --warn: #f0b25c;
      --danger: #f27b86;
      --mono: "SF Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;

      position: fixed;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 18px;
      background: radial-gradient(circle at 75% 18%, rgba(44, 62, 128, 0.24), transparent 52%),
                  rgba(5, 8, 19, 0.68);
      backdrop-filter: blur(14px) saturate(130%);
      -webkit-backdrop-filter: blur(14px) saturate(130%);
      opacity: 0;
      visibility: hidden;
      pointer-events: none;
      transition: opacity 220ms cubic-bezier(0.22, 1, 0.36, 1), visibility 220ms linear;
    }

    .qw-overlay.is-open {
      opacity: 1;
      visibility: visible;
      pointer-events: auto;
    }

    .qw-dialog {
      position: relative;
      width: min(900px, calc(100vw - 32px));
      height: min(670px, calc(100vh - 36px));
      display: flex;
      flex-direction: column;
      overflow: hidden;
      border-radius: 20px;
      background:
        radial-gradient(620px 320px at 94% -4%, rgba(229, 185, 105, 0.13), transparent 64%),
        radial-gradient(520px 360px at 12% 106%, rgba(108, 152, 255, 0.12), transparent 65%),
        linear-gradient(160deg, rgba(16, 22, 46, 0.96) 0%, rgba(10, 14, 30, 0.98) 100%);
      border: 1px solid var(--gold-line);
      box-shadow:
        0 34px 96px rgba(2, 4, 14, 0.78),
        0 8px 28px rgba(2, 4, 14, 0.45),
        0 0 0 1px rgba(255, 255, 255, 0.04) inset;
      transform: translateY(12px) scale(0.975);
      transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .qw-overlay.is-open .qw-dialog {
      transform: translateY(0) scale(1);
    }

    /* Hairline gold crown accent */
    .qw-dialog::before {
      content: "";
      position: absolute;
      top: 0;
      left: 8%;
      right: 8%;
      height: 1px;
      background: linear-gradient(90deg, transparent 0%, rgba(229, 185, 105, 0.62) 50%, transparent 100%);
      pointer-events: none;
      z-index: 3;
    }

    /* ================= Header ================= */
    .qw-header {
      flex: 0 0 auto;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding: 16px 22px;
      background: rgba(8, 12, 26, 0.52);
      border-bottom: 1px solid rgba(229, 185, 105, 0.14);
    }

    .qw-head-left {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }

    .qw-emblem {
      width: 36px;
      height: 36px;
      border-radius: 11px;
      display: grid;
      place-items: center;
      color: var(--gold-bright);
      background: linear-gradient(145deg, rgba(229, 185, 105, 0.2), rgba(229, 185, 105, 0.05));
      border: 1px solid rgba(229, 185, 105, 0.34);
      box-shadow: 0 4px 14px rgba(229, 185, 105, 0.14);
      flex: 0 0 auto;
    }

    .qw-title-wrap {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
      min-width: 0;
    }

    .qw-title {
      margin: 0;
      font-size: 16.5px;
      font-weight: 650;
      letter-spacing: 0.01em;
      color: var(--text-1);
      line-height: 1.2;
    }

    .qw-status-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 3px 9px;
      border-radius: 999px;
      font-size: 11.5px;
      font-weight: 500;
      letter-spacing: 0.01em;
      color: #e9cf96;
      background: rgba(229, 185, 105, 0.1);
      border: 1px solid rgba(229, 185, 105, 0.26);
      white-space: nowrap;
    }

    .qw-status-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--ok);
      box-shadow: 0 0 8px rgba(92, 214, 166, 0.85);
    }

    .qw-head-right {
      display: flex;
      align-items: center;
      gap: 12px;
      flex: 0 0 auto;
    }

    .qw-master-wrap {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 5px 10px 5px 12px;
      border-radius: 999px;
      background: rgba(22, 30, 60, 0.72);
      border: 1px solid rgba(229, 185, 105, 0.18);
    }

    .qw-master-label {
      font-size: 12.5px;
      font-weight: 550;
      color: var(--text-2);
      white-space: nowrap;
      user-select: none;
    }

    .qw-master-wrap.is-on .qw-master-label {
      color: var(--gold-bright);
    }

    .qw-head-sep {
      width: 1px;
      height: 20px;
      background: rgba(229, 185, 105, 0.16);
    }

    .qw-close-btn {
      width: 34px;
      height: 34px;
      border-radius: 10px;
      border: 1px solid rgba(196, 206, 232, 0.14);
      background: rgba(255, 255, 255, 0.04);
      color: var(--text-2);
      display: grid;
      place-items: center;
      cursor: pointer;
      transition: background 150ms ease, color 150ms ease, border-color 150ms ease, transform 120ms ease;
    }

    .qw-close-btn:hover {
      background: rgba(229, 185, 105, 0.14);
      border-color: rgba(229, 185, 105, 0.34);
      color: var(--text-1);
    }

    .qw-close-btn:active {
      transform: scale(0.94);
    }

    .qw-close-btn:focus-visible,
    button:focus-visible,
    input:focus-visible {
      outline: 2px solid var(--gold);
      outline-offset: 2px;
    }

    /* ================= Body 2-column ================= */
    .qw-body {
      flex: 1 1 auto;
      min-height: 0;
      display: grid;
      grid-template-columns: 196px 1fr;
    }

    .qw-sidebar {
      display: flex;
      flex-direction: column;
      padding: 16px 12px 14px;
      background: rgba(7, 10, 23, 0.46);
      border-right: 1px solid rgba(229, 185, 105, 0.12);
      gap: 4px;
    }

    .qw-tab-btn {
      position: relative;
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      padding: 10px 12px;
      border-radius: 11px;
      border: 1px solid transparent;
      background: transparent;
      color: var(--text-2);
      font-family: inherit;
      font-size: 13.5px;
      font-weight: 500;
      text-align: left;
      cursor: pointer;
      transition: background 150ms ease, color 150ms ease, border-color 150ms ease;
    }

    .qw-tab-btn:hover {
      background: rgba(123, 163, 255, 0.08);
      color: var(--text-1);
    }

    .qw-tab-btn.is-active {
      background: linear-gradient(135deg, rgba(229, 185, 105, 0.16), rgba(229, 185, 105, 0.06));
      border-color: rgba(229, 185, 105, 0.28);
      color: var(--gold-bright);
      font-weight: 600;
    }

    .qw-tab-btn.is-active::before {
      content: "";
      position: absolute;
      left: -1px;
      top: 9px;
      bottom: 9px;
      width: 3px;
      border-radius: 0 3px 3px 0;
      background: linear-gradient(180deg, var(--gold-bright), #c9923d);
      box-shadow: 0 0 10px rgba(229, 185, 105, 0.65);
    }

    .qw-tab-icon {
      display: inline-flex;
      opacity: 0.86;
      flex: 0 0 auto;
    }

    .qw-tab-btn.is-active .qw-tab-icon {
      opacity: 1;
    }

    .qw-tab-count {
      margin-left: auto;
      padding: 1px 7px;
      border-radius: 999px;
      font-size: 11px;
      font-family: var(--mono);
      color: var(--text-3);
      background: rgba(255, 255, 255, 0.06);
    }

    .qw-tab-btn.is-active .qw-tab-count {
      color: var(--gold-bright);
      background: rgba(229, 185, 105, 0.16);
    }

    .qw-side-foot {
      margin-top: auto;
      padding: 12px 10px 4px;
      border-top: 1px solid rgba(229, 185, 105, 0.1);
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .qw-side-meta {
      font-size: 11.5px;
      color: var(--text-3);
      line-height: 1.45;
    }

    .qw-side-meta strong {
      color: var(--text-2);
      font-weight: 600;
    }

    .qw-side-kbd {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
      font-size: 11px;
      color: var(--text-3);
    }

    /* ================= Main Pane ================= */
    .qw-content {
      position: relative;
      overflow-y: auto;
      padding: 20px 24px 26px;
      scrollbar-width: thin;
      scrollbar-color: rgba(229, 185, 105, 0.28) transparent;
    }

    .qw-content::-webkit-scrollbar {
      width: 6px;
    }

    .qw-content::-webkit-scrollbar-track {
      background: transparent;
    }

    .qw-content::-webkit-scrollbar-thumb {
      background: rgba(229, 185, 105, 0.24);
      border-radius: 999px;
    }

    .qw-content::-webkit-scrollbar-thumb:hover {
      background: rgba(229, 185, 105, 0.42);
    }

    .qw-disabled-banner {
      display: none;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 16px;
      padding: 10px 14px;
      border-radius: 12px;
      background: rgba(240, 178, 92, 0.1);
      border: 1px solid rgba(240, 178, 92, 0.3);
      color: #f7d9a8;
      font-size: 12.5px;
    }

    .qw-disabled-banner.is-visible {
      display: flex;
    }

    .qw-tab-pane {
      display: none;
      animation: qwFadeIn 180ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .qw-tab-pane.is-active {
      display: block;
    }

    @keyframes qwFadeIn {
      from { opacity: 0; transform: translateY(4px); }
      to { opacity: 1; transform: translateY(0); }
    }

    .qw-sec-head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 12px;
      margin: 0 0 12px;
    }

    .qw-sec-title {
      font-size: 12px;
      font-weight: 650;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--gold);
    }

    .qw-sec-sub {
      font-size: 12px;
      color: var(--text-3);
    }

    .qw-sec {
      margin-bottom: 20px;
    }

    .qw-sec:last-child {
      margin-bottom: 0;
    }

    /* ================= Toggle Switch ================= */
    .qw-switch {
      position: relative;
      display: inline-flex;
      align-items: center;
      width: 40px;
      height: 22px;
      cursor: pointer;
      flex: 0 0 auto;
    }

    .qw-switch input {
      position: absolute;
      inset: 0;
      opacity: 0;
      margin: 0;
      cursor: pointer;
    }

    .qw-switch-track {
      position: relative;
      width: 40px;
      height: 22px;
      border-radius: 999px;
      background: rgba(148, 162, 199, 0.22);
      border: 1px solid rgba(196, 206, 232, 0.2);
      transition: background 180ms ease, border-color 180ms ease, box-shadow 180ms ease;
    }

    .qw-switch-track::after {
      content: "";
      position: absolute;
      top: 2px;
      left: 2px;
      width: 16px;
      height: 16px;
      border-radius: 50%;
      background: #e6ecff;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.35);
      transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1), background 180ms ease;
    }

    .qw-switch input:checked + .qw-switch-track {
      background: linear-gradient(135deg, #f2ce85, #d19940);
      border-color: rgba(243, 210, 143, 0.65);
      box-shadow: 0 0 14px rgba(229, 185, 105, 0.32);
    }

    .qw-switch input:checked + .qw-switch-track::after {
      transform: translateX(18px);
      background: #101426;
    }

    .qw-switch input:focus-visible + .qw-switch-track {
      outline: 2px solid var(--gold);
      outline-offset: 2px;
    }

    /* ================= Setting Card & Rows ================= */
    .qw-card {
      border-radius: 14px;
      background: var(--bg-card);
      border: 1px solid rgba(229, 185, 105, 0.14);
      overflow: hidden;
    }

    .qw-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding: 13px 16px;
      border-bottom: 1px solid rgba(196, 206, 232, 0.08);
      transition: opacity 150ms ease;
    }

    .qw-row:last-child {
      border-bottom: none;
    }

    .qw-row.is-dim {
      opacity: 0.5;
    }

    .qw-row-copy {
      display: flex;
      flex-direction: column;
      gap: 3px;
      min-width: 0;
    }

    .qw-row-copy strong {
      font-size: 13.5px;
      font-weight: 600;
      color: var(--text-1);
      line-height: 1.35;
    }

    .qw-row-copy small {
      font-size: 12px;
      color: var(--text-3);
      line-height: 1.45;
    }

    /* ================= Segmented Control ================= */
    .qw-seg {
      display: inline-flex;
      align-items: center;
      padding: 3px;
      border-radius: 10px;
      background: rgba(8, 11, 24, 0.72);
      border: 1px solid rgba(196, 206, 232, 0.14);
      gap: 2px;
      flex: 0 0 auto;
    }

    .qw-seg button {
      padding: 5px 11px;
      border: none;
      border-radius: 7px;
      background: transparent;
      color: var(--text-2);
      font-family: inherit;
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
      white-space: nowrap;
      transition: background 150ms ease, color 150ms ease;
    }

    .qw-seg button:hover {
      color: var(--text-1);
      background: rgba(255, 255, 255, 0.05);
    }

    .qw-seg button.is-active {
      background: linear-gradient(135deg, rgba(229, 185, 105, 0.24), rgba(229, 185, 105, 0.12));
      color: var(--gold-bright);
      box-shadow: 0 0 0 1px rgba(229, 185, 105, 0.36) inset;
      font-weight: 600;
    }

    /* ================= Buttons ================= */
    .qw-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 7px;
      padding: 8px 14px;
      border-radius: 10px;
      font-family: inherit;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
      border: 1px solid transparent;
      transition: transform 120ms ease, background 150ms ease, border-color 150ms ease, box-shadow 150ms ease;
      white-space: nowrap;
    }

    .qw-btn:active {
      transform: scale(0.97);
    }

    .qw-btn-primary {
      background: linear-gradient(135deg, #f3d28f 0%, #d49b42 100%);
      color: #101426;
      box-shadow: 0 6px 20px rgba(229, 185, 105, 0.28);
    }

    .qw-btn-primary:hover {
      background: linear-gradient(135deg, #f8dca1 0%, #dfa84f 100%);
      box-shadow: 0 8px 24px rgba(229, 185, 105, 0.4);
    }

    .qw-btn-ghost {
      background: rgba(255, 255, 255, 0.045);
      border-color: rgba(196, 206, 232, 0.18);
      color: var(--text-1);
    }

    .qw-btn-ghost:hover {
      background: rgba(229, 185, 105, 0.12);
      border-color: rgba(229, 185, 105, 0.36);
      color: var(--gold-bright);
    }

    .qw-btn-gold-outline {
      background: rgba(229, 185, 105, 0.1);
      border-color: rgba(229, 185, 105, 0.36);
      color: var(--gold-bright);
    }

    .qw-btn-gold-outline:hover {
      background: rgba(229, 185, 105, 0.18);
      border-color: rgba(229, 185, 105, 0.56);
    }

    .qw-btn-danger {
      background: rgba(242, 123, 134, 0.1);
      border-color: rgba(242, 123, 134, 0.32);
      color: #ffb0b8;
    }

    .qw-btn-danger:hover {
      background: rgba(242, 123, 134, 0.2);
      border-color: rgba(242, 123, 134, 0.52);
      color: #ffd5d9;
    }

    .qw-btn-sm {
      padding: 6px 11px;
      font-size: 12px;
      border-radius: 8px;
    }

    /* ================= Tab 1: Skin Cards ================= */
    .qw-skin-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px;
    }

    .qw-skin-card {
      position: relative;
      display: flex;
      flex-direction: column;
      padding: 0;
      border-radius: 15px;
      overflow: hidden;
      text-align: left;
      font-family: inherit;
      background: var(--bg-card);
      border: 1px solid rgba(196, 206, 232, 0.14);
      cursor: pointer;
      transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1), border-color 180ms ease, box-shadow 180ms ease, background 180ms ease;
    }

    .qw-skin-card:hover {
      transform: translateY(-2px);
      background: var(--bg-card-hover);
      border-color: rgba(229, 185, 105, 0.38);
      box-shadow: 0 12px 28px rgba(3, 6, 18, 0.42);
    }

    .qw-skin-card.is-active {
      border-color: rgba(229, 185, 105, 0.78);
      box-shadow:
        0 0 0 1px rgba(229, 185, 105, 0.34),
        0 14px 32px rgba(229, 185, 105, 0.14);
    }

    .qw-skin-thumb {
      position: relative;
      width: 100%;
      aspect-ratio: 16 / 9;
      overflow: hidden;
      background: #0c1024;
      border-bottom: 1px solid rgba(255, 255, 255, 0.06);
    }

    .qw-skin-thumb img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      transition: transform 360ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .qw-skin-card:hover .qw-skin-thumb img {
      transform: scale(1.035);
    }

    .qw-skin-thumb-vignette {
      position: absolute;
      inset: 0;
      background: linear-gradient(180deg, rgba(7, 10, 22, 0.28) 0%, rgba(7, 10, 22, 0.05) 45%, rgba(7, 10, 22, 0.65) 100%);
      pointer-events: none;
    }

    /* Native mini-app preview illustration inside card */
    .qw-native-preview {
      position: absolute;
      inset: 0;
      display: grid;
      grid-template-columns: 32% 1fr;
      background: #ffffff;
    }

    .qw-native-side {
      background: #f3f5f8;
      border-right: 1px solid #e5e8f0;
      padding: 12px 9px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .qw-native-bar {
      height: 5px;
      border-radius: 99px;
      background: #d8deea;
    }

    .qw-native-main {
      padding: 14px 14px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 8px;
    }

    .qw-native-pill {
      width: 78%;
      height: 22px;
      border-radius: 8px;
      background: #f6f8fc;
      border: 1px solid #dfe4f0;
      display: flex;
      align-items: center;
      justify-content: flex-end;
      padding: 0 5px;
    }

    .qw-native-dot {
      width: 11px;
      height: 11px;
      border-radius: 50%;
      background: #426eff;
    }

    /* Subtle mini UI silhouette over themed wallpaper */
    .qw-mini-ui {
      position: absolute;
      left: 10px;
      bottom: 10px;
      width: 56%;
      height: 44px;
      border-radius: 8px;
      background: rgba(11, 16, 36, 0.62);
      border: 1px solid rgba(255, 255, 255, 0.14);
      backdrop-filter: blur(6px);
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 9px;
      pointer-events: none;
    }

    .qw-mini-ui.is-light {
      background: rgba(255, 255, 255, 0.78);
      border-color: rgba(24, 30, 62, 0.12);
    }

    .qw-mini-lines {
      display: flex;
      flex-direction: column;
      gap: 5px;
      width: 68%;
    }

    .qw-mini-lines i {
      display: block;
      height: 4px;
      border-radius: 99px;
      background: rgba(244, 246, 255, 0.52);
    }

    .qw-mini-ui.is-light .qw-mini-lines i {
      background: rgba(29, 31, 64, 0.36);
    }

    .qw-mini-lines i:last-child {
      width: 62%;
      opacity: 0.65;
    }

    .qw-mini-accent {
      width: 18px;
      height: 18px;
      border-radius: 50%;
      flex: 0 0 auto;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
    }

    .qw-thumb-top {
      position: absolute;
      top: 9px;
      left: 9px;
      right: 9px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      z-index: 2;
    }

    .qw-thumb-tags {
      display: flex;
      align-items: center;
      gap: 5px;
    }

    .qw-chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 7px;
      border-radius: 6px;
      font-size: 10.5px;
      font-weight: 650;
      letter-spacing: 0.02em;
      background: rgba(9, 13, 28, 0.72);
      border: 1px solid rgba(255, 255, 255, 0.16);
      color: #f4f6ff;
      backdrop-filter: blur(8px);
    }

    .qw-chip-gold {
      background: rgba(22, 18, 12, 0.72);
      border-color: rgba(243, 210, 143, 0.58);
      color: #fce5b2;
    }

    .qw-active-pill {
      display: none;
      align-items: center;
      gap: 4px;
      padding: 3px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 650;
      background: linear-gradient(135deg, #f3d28f, #d39b43);
      color: #101426;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35);
    }

    .qw-skin-card.is-active .qw-active-pill {
      display: inline-flex;
    }

    .qw-skin-info {
      padding: 12px 14px 13px;
      display: flex;
      flex-direction: column;
      gap: 4px;
      flex: 1 1 auto;
    }

    .qw-skin-name-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .qw-skin-name {
      font-size: 14.5px;
      font-weight: 650;
      color: var(--text-1);
      line-height: 1.3;
    }

    .qw-ground-tag {
      font-size: 10.5px;
      padding: 2px 6px;
      border-radius: 5px;
      background: rgba(255, 255, 255, 0.06);
      color: var(--text-3);
      border: 1px solid rgba(255, 255, 255, 0.08);
    }

    .qw-skin-sub {
      font-size: 12px;
      color: var(--gold);
      opacity: 0.92;
    }

    .qw-skin-card.is-native .qw-skin-sub {
      color: #93b0ff;
    }

    .qw-skin-desc {
      margin: 2px 0 0;
      font-size: 11.8px;
      line-height: 1.5;
      color: var(--text-3);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    /* Dashed future skin pack card */
    .qw-future-card {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      gap: 9px;
      min-height: 218px;
      padding: 20px 16px;
      border-radius: 15px;
      background: rgba(16, 22, 46, 0.34);
      border: 1.5px dashed rgba(229, 185, 105, 0.28);
      color: var(--text-2);
      font-family: inherit;
      cursor: pointer;
      transition: border-color 160ms ease, background 160ms ease;
    }

    .qw-future-card:hover {
      border-color: rgba(229, 185, 105, 0.54);
      background: rgba(229, 185, 105, 0.06);
    }

    .qw-future-icon {
      width: 40px;
      height: 40px;
      border-radius: 12px;
      display: grid;
      place-items: center;
      color: var(--gold);
      background: rgba(229, 185, 105, 0.1);
      border: 1px solid rgba(229, 185, 105, 0.24);
    }

    .qw-future-card strong {
      font-size: 13.5px;
      font-weight: 600;
      color: var(--text-1);
    }

    .qw-future-card small {
      font-size: 12px;
      color: var(--text-3);
      line-height: 1.5;
      max-width: 240px;
    }

    .qw-future-pills {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 5px;
      margin-top: 2px;
    }

    .qw-future-pills span {
      padding: 2px 7px;
      border-radius: 999px;
      font-size: 10.5px;
      color: var(--text-3);
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(255, 255, 255, 0.07);
    }

    /* ================= DIY Custom Skin Pack Section ================= */
    .qw-diy-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 10px;
    }

    .qw-diy-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    .qw-diy-guide {
      margin: 0 0 12px;
      padding: 10px 13px;
      border-radius: 11px;
      font-size: 12px;
      line-height: 1.55;
      color: var(--text-2);
      background: rgba(229, 185, 105, 0.07);
      border: 1px solid rgba(229, 185, 105, 0.2);
    }

    .qw-diy-guide strong {
      color: var(--gold-bright);
      font-weight: 600;
    }

    .qw-dropzone {
      position: relative;
      border-radius: 14px;
      padding: 14px;
      border: 1.5px dashed rgba(229, 185, 105, 0.26);
      background: rgba(16, 22, 46, 0.34);
      transition: border-color 160ms ease, background 160ms ease, box-shadow 160ms ease;
    }

    .qw-dropzone.is-dragover {
      border-color: var(--gold-bright);
      background: rgba(229, 185, 105, 0.12);
      box-shadow: 0 0 0 3px rgba(229, 185, 105, 0.16);
    }

    .qw-dropzone-empty {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 7px;
      padding: 18px 12px;
      text-align: center;
      cursor: pointer;
    }

    .qw-dropzone-empty strong {
      font-size: 13px;
      font-weight: 600;
      color: var(--text-1);
    }

    .qw-dropzone-empty small {
      font-size: 11.8px;
      color: var(--text-3);
      max-width: 440px;
      line-height: 1.5;
    }

    .qw-paste-box {
      display: none;
      margin-bottom: 12px;
      padding: 12px;
      border-radius: 12px;
      background: rgba(10, 14, 30, 0.72);
      border: 1px solid rgba(229, 185, 105, 0.24);
      flex-direction: column;
      gap: 9px;
    }

    .qw-paste-box.is-open {
      display: flex;
    }

    .qw-paste-textarea {
      width: 100%;
      min-height: 104px;
      resize: vertical;
      border-radius: 9px;
      padding: 9px 11px;
      border: 1px solid rgba(196, 206, 232, 0.18);
      background: rgba(8, 11, 24, 0.85);
      color: var(--text-1);
      font-family: var(--mono);
      font-size: 11.5px;
      line-height: 1.5;
      outline: none;
    }

    .qw-paste-textarea:focus {
      border-color: var(--gold);
    }

    .qw-paste-foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .qw-paste-hint {
      font-size: 11.5px;
      color: var(--text-3);
    }

    .qw-skin-card-wrap {
      position: relative;
      display: flex;
      flex-direction: column;
    }

    .qw-skin-card-tools {
      position: absolute;
      right: 10px;
      bottom: 10px;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      z-index: 4;
    }

    .qw-card-tool-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      height: 24px;
      padding: 0 7px;
      border-radius: 7px;
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: rgba(9, 13, 28, 0.82);
      color: var(--text-2);
      font-family: inherit;
      font-size: 11px;
      cursor: pointer;
      backdrop-filter: blur(8px);
      transition: background 140ms ease, color 140ms ease, border-color 140ms ease;
    }

    .qw-card-tool-btn:hover {
      background: rgba(24, 33, 68, 0.96);
      color: var(--text-1);
      border-color: rgba(229, 185, 105, 0.45);
    }

    .qw-card-tool-btn.is-danger:hover,
    .qw-card-tool-btn.is-confirm {
      background: rgba(242, 123, 134, 0.22);
      color: #ffadb5;
      border-color: rgba(242, 123, 134, 0.6);
    }

    /* ================= Import Preview Modal (Inside Shadow DOM) ================= */
    .qw-import-backdrop {
      position: absolute;
      inset: 0;
      z-index: 20;
      display: none;
      align-items: center;
      justify-content: center;
      padding: 18px;
      background: rgba(5, 8, 20, 0.72);
      backdrop-filter: blur(8px);
    }

    .qw-import-backdrop.is-open {
      display: flex;
    }

    .qw-import-modal {
      width: min(490px, 100%);
      border-radius: 17px;
      padding: 18px 20px;
      background: linear-gradient(160deg, rgba(20, 27, 56, 0.98) 0%, rgba(11, 15, 34, 0.99) 100%);
      border: 1px solid var(--gold-line-strong);
      box-shadow: 0 28px 72px rgba(2, 4, 14, 0.84);
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .qw-import-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }

    .qw-import-head h3 {
      margin: 0;
      font-size: 15px;
      font-weight: 650;
      color: var(--text-1);
    }

    .qw-import-preview-card {
      display: flex;
      align-items: stretch;
      gap: 13px;
      padding: 12px;
      border-radius: 13px;
      background: rgba(10, 14, 30, 0.7);
      border: 1px solid rgba(229, 185, 105, 0.18);
    }

    .qw-import-thumb {
      position: relative;
      width: 144px;
      aspect-ratio: 16 / 10;
      border-radius: 10px;
      overflow: hidden;
      flex: 0 0 auto;
      border: 1px solid rgba(255, 255, 255, 0.12);
      display: grid;
      grid-template-columns: 28% 1fr;
    }

    .qw-import-thumb img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: 82% 24%;
    }

    .qw-import-meta {
      min-width: 0;
      flex: 1 1 auto;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .qw-import-badges {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
    }

    .qw-import-badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 7px;
      border-radius: 6px;
      font-size: 10.8px;
      font-weight: 600;
      background: rgba(255, 255, 255, 0.08);
      color: var(--text-2);
    }

    .qw-import-badge.is-pass {
      background: rgba(92, 214, 166, 0.16);
      color: #7ee8be;
    }

    .qw-import-badge.is-warn {
      background: rgba(240, 178, 92, 0.18);
      color: #f6c97c;
    }

    .qw-import-desc {
      margin: 0;
      font-size: 11.8px;
      line-height: 1.48;
      color: var(--text-2);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    .qw-import-assets {
      display: flex;
      align-items: center;
      gap: 5px;
      font-size: 11px;
      color: var(--text-3);
    }

    .qw-import-field {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .qw-import-field label {
      font-size: 12px;
      font-weight: 550;
      color: var(--text-2);
    }

    .qw-import-input {
      width: 100%;
      height: 36px;
      border-radius: 9px;
      padding: 0 11px;
      border: 1px solid rgba(229, 185, 105, 0.28);
      background: rgba(8, 12, 26, 0.85);
      color: var(--text-1);
      font-family: inherit;
      font-size: 13px;
      outline: none;
    }

    .qw-import-input:focus {
      border-color: var(--gold-bright);
    }

    .qw-import-warn-list {
      margin: 0;
      padding: 8px 11px;
      border-radius: 9px;
      background: rgba(240, 178, 92, 0.1);
      border: 1px solid rgba(240, 178, 92, 0.26);
      color: #f6c97c;
      font-size: 11.5px;
      line-height: 1.5;
      list-style: none;
    }

    .qw-import-foot {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 2px;
    }

    /* ================= Tab 2: Motion & Intro Hero ================= */
    .qw-intro-hero {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding: 18px 20px;
      margin-bottom: 18px;
      border-radius: 16px;
      overflow: hidden;
      background:
        radial-gradient(280px 180px at 90% 20%, rgba(229, 185, 105, 0.2), transparent 70%),
        linear-gradient(135deg, rgba(24, 33, 68, 0.9) 0%, rgba(15, 21, 44, 0.92) 100%);
      border: 1px solid rgba(229, 185, 105, 0.3);
    }

    .qw-intro-copy {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }

    .qw-intro-kicker {
      font-family: var(--mono);
      font-size: 10.5px;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--gold);
    }

    .qw-intro-title {
      font-size: 15.5px;
      font-weight: 650;
      color: var(--text-1);
    }

    .qw-intro-line {
      font-size: 12.2px;
      color: var(--text-2);
      line-height: 1.45;
    }

    /* ================= Tab 3: Tuning Sliders ================= */
    .qw-tuning-notice {
      display: none;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 14px 16px;
      margin-bottom: 16px;
      border-radius: 13px;
      background: rgba(123, 163, 255, 0.1);
      border: 1px solid rgba(123, 163, 255, 0.28);
      color: var(--text-1);
      font-size: 12.8px;
    }

    .qw-tuning-notice.is-visible {
      display: flex;
    }

    .qw-tuning-wrap.is-locked {
      opacity: 0.45;
      pointer-events: none;
    }

    .qw-slider-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }

    .qw-slider-card {
      padding: 12px 14px 13px;
      border-radius: 13px;
      background: var(--bg-card);
      border: 1px solid rgba(229, 185, 105, 0.13);
      display: flex;
      flex-direction: column;
      gap: 9px;
    }

    .qw-slider-card.is-wide {
      grid-column: 1 / -1;
    }

    .qw-slider-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .qw-slider-label {
      font-size: 12.8px;
      font-weight: 550;
      color: var(--text-1);
    }

    .qw-slider-val {
      font-family: var(--mono);
      font-size: 12px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      color: var(--gold-bright);
      padding: 2px 7px;
      border-radius: 6px;
      background: rgba(229, 185, 105, 0.12);
      border: 1px solid rgba(229, 185, 105, 0.22);
    }

    .qw-range {
      -webkit-appearance: none;
      appearance: none;
      width: 100%;
      height: 5px;
      border-radius: 999px;
      background: linear-gradient(
        90deg,
        var(--gold) 0%,
        var(--gold) var(--pct, 50%),
        rgba(196, 206, 232, 0.18) var(--pct, 50%),
        rgba(196, 206, 232, 0.18) 100%
      );
      cursor: pointer;
      outline: none;
    }

    .qw-range::-webkit-slider-thumb {
      -webkit-appearance: none;
      appearance: none;
      width: 16px;
      height: 16px;
      border-radius: 50%;
      background: #f9e4b4;
      border: 2px solid #13182f;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.45), 0 0 0 1px rgba(229, 185, 105, 0.7);
      cursor: pointer;
      transition: transform 120ms ease;
    }

    .qw-range::-webkit-slider-thumb:hover {
      transform: scale(1.12);
    }

    .qw-range::-moz-range-thumb {
      width: 16px;
      height: 16px;
      border-radius: 50%;
      background: #f9e4b4;
      border: 2px solid #13182f;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.45);
      cursor: pointer;
    }

    /* Accent Swatches */
    .qw-swatches {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 9px;
    }

    .qw-swatch {
      position: relative;
      width: 26px;
      height: 26px;
      border-radius: 50%;
      border: 2px solid rgba(255, 255, 255, 0.18);
      cursor: pointer;
      padding: 0;
      display: grid;
      place-items: center;
      transition: transform 140ms ease, box-shadow 140ms ease, border-color 140ms ease;
    }

    .qw-swatch:hover {
      transform: scale(1.1);
    }

    .qw-swatch.is-active {
      border-color: #ffffff;
      box-shadow: 0 0 0 2px #0d1226, 0 0 0 4px var(--gold);
    }

    .qw-swatch-check {
      display: none;
      color: #0e1224;
    }

    .qw-swatch.is-active .qw-swatch-check {
      display: inline-flex;
    }

    .qw-color-custom {
      position: relative;
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 4px 10px 4px 6px;
      border-radius: 999px;
      background: rgba(9, 13, 28, 0.72);
      border: 1px solid rgba(229, 185, 105, 0.24);
      cursor: pointer;
      font-family: var(--mono);
      font-size: 11.5px;
      color: var(--text-2);
      transition: border-color 150ms ease, color 150ms ease;
    }

    .qw-color-custom:hover {
      border-color: rgba(229, 185, 105, 0.5);
      color: var(--text-1);
    }

    .qw-color-custom input[type="color"] {
      position: absolute;
      inset: 0;
      opacity: 0;
      width: 100%;
      height: 100%;
      cursor: pointer;
    }

    .qw-color-dot {
      width: 18px;
      height: 18px;
      border-radius: 50%;
      border: 1px solid rgba(255, 255, 255, 0.35);
      display: grid;
      place-items: center;
      color: #101426;
    }

    /* WCAG Contrast Strip */
    .qw-contrast-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
    }

    .qw-contrast-item {
      padding: 11px 12px;
      border-radius: 12px;
      background: var(--bg-card);
      border: 1px solid rgba(196, 206, 232, 0.12);
      display: flex;
      flex-direction: column;
      gap: 7px;
    }

    .qw-contrast-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }

    .qw-contrast-name {
      font-size: 11.8px;
      color: var(--text-2);
    }

    .qw-contrast-grade {
      padding: 1px 6px;
      border-radius: 999px;
      font-family: var(--mono);
      font-size: 10.5px;
      font-weight: 650;
    }

    .qw-contrast-grade.is-pass {
      color: #82f0c4;
      background: rgba(92, 214, 166, 0.14);
      border: 1px solid rgba(92, 214, 166, 0.34);
    }

    .qw-contrast-grade.is-warn {
      color: #ffd089;
      background: rgba(240, 178, 92, 0.14);
      border: 1px solid rgba(240, 178, 92, 0.36);
    }

    .qw-contrast-ratio {
      font-family: var(--mono);
      font-size: 16px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      color: var(--text-1);
    }

    .qw-contrast-bar {
      height: 4px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.08);
      overflow: hidden;
    }

    .qw-contrast-bar i {
      display: block;
      height: 100%;
      border-radius: 999px;
      background: linear-gradient(90deg, #5cd6a6, #e5b969);
      transition: width 200ms ease;
    }

    .qw-contrast-bar.is-warn i {
      background: linear-gradient(90deg, #f27b86, #f0b25c);
    }

    .qw-tuning-actions {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      margin-top: 16px;
      padding-top: 14px;
      border-top: 1px solid rgba(229, 185, 105, 0.12);
    }

    /* ================= Tab 4: Safety & Shortcuts ================= */
    .qw-kbd-list {
      display: flex;
      flex-direction: column;
    }

    .qw-kbd-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 12px 16px;
      border-bottom: 1px solid rgba(196, 206, 232, 0.08);
    }

    .qw-kbd-row:last-child {
      border-bottom: none;
    }

    .qw-kbd-group {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
      justify-content: flex-end;
    }

    .qw-kbd {
      display: inline-flex;
      align-items: center;
      padding: 3px 8px;
      border-radius: 7px;
      font-family: var(--mono);
      font-size: 11.5px;
      font-weight: 600;
      color: var(--gold-bright);
      background: rgba(9, 13, 28, 0.85);
      border: 1px solid rgba(229, 185, 105, 0.3);
      box-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
      white-space: nowrap;
    }

    .qw-kbd-alt {
      color: var(--text-3);
      font-size: 11px;
    }

    .qw-arch-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 11px;
    }

    .qw-arch-card {
      padding: 13px 14px;
      border-radius: 13px;
      background: var(--bg-card);
      border: 1px solid rgba(229, 185, 105, 0.14);
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .qw-arch-head {
      display: flex;
      align-items: center;
      gap: 8px;
      color: var(--gold-bright);
      font-size: 13px;
      font-weight: 620;
    }

    .qw-arch-card p {
      margin: 0;
      font-size: 12px;
      line-height: 1.55;
      color: var(--text-3);
    }

    .qw-arch-card code {
      font-family: var(--mono);
      font-size: 11px;
      padding: 1px 5px;
      border-radius: 4px;
      color: var(--gold-bright);
      background: rgba(229, 185, 105, 0.12);
    }

    /* ================= Toast ================= */
    .qw-toast {
      position: absolute;
      left: 50%;
      bottom: 18px;
      transform: translateX(-50%) translateY(12px);
      padding: 9px 15px;
      border-radius: 999px;
      background: rgba(12, 17, 36, 0.96);
      border: 1px solid rgba(229, 185, 105, 0.46);
      color: var(--gold-bright);
      font-size: 12.5px;
      font-weight: 550;
      box-shadow: 0 12px 32px rgba(2, 4, 14, 0.65);
      opacity: 0;
      pointer-events: none;
      transition: opacity 180ms ease, transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
      z-index: 10;
      max-width: calc(100% - 36px);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .qw-toast.is-show {
      opacity: 1;
      transform: translateX(-50%) translateY(0);
    }

    @media (max-width: 720px) {
      .qw-body {
        grid-template-columns: 1fr;
        grid-template-rows: auto 1fr;
      }

      .qw-sidebar {
        flex-direction: row;
        overflow-x: auto;
        padding: 10px 12px;
        border-right: none;
        border-bottom: 1px solid rgba(229, 185, 105, 0.12);
      }

      .qw-tab-btn {
        width: auto;
        white-space: nowrap;
        padding: 8px 11px;
      }

      .qw-tab-btn.is-active::before {
        display: none;
      }

      .qw-side-foot {
        display: none;
      }

      .qw-skin-grid,
      .qw-slider-grid,
      .qw-contrast-grid,
      .qw-arch-grid {
        grid-template-columns: 1fr;
      }

      .qw-intro-hero {
        flex-direction: column;
        align-items: flex-start;
      }
    }
  `;

  function buildTemplate() {
    const primaryOpenKbd = IS_MAC ? '⌘⇧K' : 'Ctrl+Shift+K';
    const altOpenKbd = IS_MAC ? 'Ctrl+Shift+K' : '⌘⇧K';
    const primaryOffKbd = IS_MAC ? '⌘⇧0' : 'Ctrl+Shift+0';
    const altOffKbd = IS_MAC ? 'Ctrl+Shift+0' : '⌘⇧0';

    return `
      <div class="qw-overlay" data-role="overlay" aria-hidden="true">
        <div class="qw-dialog" role="dialog" aria-modal="true" aria-labelledby="qw-panel-title">
          <!-- Header -->
          <header class="qw-header">
            <div class="qw-head-left">
              <div class="qw-emblem" aria-hidden="true">${ICONS.emblem}</div>
              <div class="qw-title-wrap">
                <h2 class="qw-title" id="qw-panel-title">外观与皮肤</h2>
                <span class="qw-status-badge"><i class="qw-status-dot" aria-hidden="true"></i>语义 Token 隔离 · 抗升级</span>
              </div>
            </div>
            <div class="qw-head-right">
              <label class="qw-master-wrap" data-role="master-wrap" title="关闭即一键回退原版千问">
                <span class="qw-master-label" data-role="master-label">皮肤已开启</span>
                <span class="qw-switch">
                  <input type="checkbox" data-control="enabled" aria-label="皮肤总开关" />
                  <span class="qw-switch-track"></span>
                </span>
              </label>
              <span class="qw-head-sep" aria-hidden="true"></span>
              <button type="button" class="qw-close-btn" data-action="close" title="关闭 (Esc)" aria-label="关闭设置中心">
                ${ICONS.close}
              </button>
            </div>
          </header>

          <!-- Body -->
          <div class="qw-body">
            <!-- Left Navigation -->
            <nav class="qw-sidebar" aria-label="外观与皮肤分区">
              <button type="button" class="qw-tab-btn is-active" data-tab="skins">
                <span class="qw-tab-icon">${ICONS.skins}</span>
                <span>皮肤方案</span>
                <span class="qw-tab-count" data-role="skin-count">2</span>
              </button>
              <button type="button" class="qw-tab-btn" data-tab="motion">
                <span class="qw-tab-icon">${ICONS.motion}</span>
                <span>开场与动效</span>
              </button>
              <button type="button" class="qw-tab-btn" data-tab="tuning">
                <span class="qw-tab-icon">${ICONS.tuning}</span>
                <span>视觉精调</span>
              </button>
              <button type="button" class="qw-tab-btn" data-tab="safety">
                <span class="qw-tab-icon">${ICONS.safety}</span>
                <span>兼容与安全</span>
              </button>

              <div class="qw-side-foot">
                <div class="qw-side-meta">当前方案：<strong data-role="side-active-name">青花星穹</strong></div>
                <div class="qw-side-kbd">
                  <kbd class="qw-kbd">${primaryOpenKbd}</kbd><span>唤起</span>
                  <kbd class="qw-kbd">${primaryOffKbd}</kbd><span>回退</span>
                </div>
              </div>
            </nav>

            <!-- Main Content -->
            <main class="qw-content" data-role="content">
              <div class="qw-disabled-banner" data-role="disabled-banner">
                <span>皮肤总开关已关闭，当前为原生千问界面。点击任意皮肤卡片或重新开启即可瞬间生效。</span>
                <button type="button" class="qw-btn qw-btn-primary qw-btn-sm" data-action="enable-master">重新开启皮肤</button>
              </div>

              <!-- TAB 1: 皮肤方案 -->
              <section class="qw-tab-pane is-active" data-pane="skins" aria-label="皮肤方案">
                <div class="qw-sec">
                  <div class="qw-sec-head">
                    <span class="qw-sec-title">官方内置皮肤方案（7 套全开）</span>
                    <span class="qw-sec-sub">点击卡片即刻切换，无需刷新页面</span>
                  </div>
                  <div class="qw-skin-grid" data-role="skin-grid"></div>
                </div>

                <div class="qw-sec">
                  <div class="qw-diy-bar">
                    <div class="qw-sec-head" style="margin:0;">
                      <span class="qw-sec-title">自定义与外部皮肤包（DIY）</span>
                    </div>
                    <div class="qw-diy-actions">
                      <input type="file" accept=".zip,.json,application/zip,application/json" style="display:none" data-role="pack-file-input" />
                      <button type="button" class="qw-btn qw-btn-gold-outline qw-btn-sm" data-action="copy-authoring-prompt">
                        ${ICONS.copy}
                        <span>复制 AI 制作提示词</span>
                      </button>
                      <button type="button" class="qw-btn qw-btn-primary qw-btn-sm" data-action="trigger-import-pack">
                        ${ICONS.upload}
                        <span>导入皮肤包</span>
                      </button>
                      <button type="button" class="qw-btn qw-btn-ghost qw-btn-sm" data-action="toggle-paste-json">
                        ${ICONS.code}
                        <span>粘贴 JSON</span>
                      </button>
                    </div>
                  </div>
                  <p class="qw-diy-guide">
                    <strong>零门槛制作专属皮肤：</strong>① 点「复制 AI 制作提示词」发给千问 / Claude Code / Codex / Antigravity 生成 <code>.qwskin.zip</code>（含壁纸与透明立绘）→ ② 直接拖入下方或点「导入皮肤包」预览配色对比度并一键启用。
                  </p>
                  <div class="qw-paste-box" data-role="paste-box">
                    <textarea class="qw-paste-textarea" data-role="paste-textarea" placeholder="把 AI 输出的 skin.json 完整代码块粘贴到这里（自动忽略 \`\`\`json 围栏）..."></textarea>
                    <div class="qw-paste-foot">
                      <span class="qw-paste-hint">支持纯配色 JSON 预览导入；如需打包壁纸与立绘请使用 .qwskin.zip</span>
                      <div style="display:flex;gap:8px;">
                        <button type="button" class="qw-btn qw-btn-ghost qw-btn-sm" data-action="toggle-paste-json">取消</button>
                        <button type="button" class="qw-btn qw-btn-primary qw-btn-sm" data-action="inspect-pasted-json">解析并预览</button>
                      </div>
                    </div>
                  </div>
                  <div class="qw-dropzone" data-role="pack-dropzone">
                    <div class="qw-skin-grid" data-role="custom-skin-grid"></div>
                    <div class="qw-dropzone-empty" data-role="custom-empty" data-action="trigger-import-pack">
                      <span class="qw-future-icon" aria-hidden="true">${ICONS.pack}</span>
                      <strong>拖拽 .qwskin.zip / skin.json 到此处，或点击选择文件导入</strong>
                      <small>支持自带 16:9 壁纸、透明立绘与开场动画素材，导入前自动体检对比度与图片安全魔数，本地持久化保存。</small>
                    </div>
                  </div>
                </div>
              </section>

              <!-- TAB 2: 开场与动效 -->
              <section class="qw-tab-pane" data-pane="motion" aria-label="开场与动效">
                <div class="qw-intro-hero">
                  <div class="qw-intro-copy">
                    <span class="qw-intro-kicker" data-role="intro-kicker">LADY QWEN · CINEMATIC INTRO</span>
                    <strong class="qw-intro-title" data-role="intro-title">青花星穹 · 执扇启卷</strong>
                    <span class="qw-intro-line" data-role="intro-line">代码描线 → 粒子聚像 → 光波绽放，点击或按 Esc 随时跳过</span>
                  </div>
                  <button type="button" class="qw-btn qw-btn-primary" data-action="play-intro">
                    ${ICONS.play}
                    <span>立即全屏试播开场动画</span>
                  </button>
                </div>

                <div class="qw-sec">
                  <div class="qw-sec-head">
                    <span class="qw-sec-title">启动开场演出</span>
                    <span class="qw-sec-sub">全屏 100vw × 100vh Shadow DOM 独立渲染</span>
                  </div>
                  <div class="qw-card">
                    <div class="qw-row">
                      <div class="qw-row-copy">
                        <strong>启动千问时展示全屏开场动画</strong>
                        <small>进入千问时以代码绘人与主题粒子开场，自动淡出至对话界面</small>
                      </div>
                      <label class="qw-switch">
                        <input type="checkbox" data-control="introEnabled" />
                        <span class="qw-switch-track"></span>
                      </label>
                    </div>
                    <div class="qw-row" data-role="intro-freq-row">
                      <div class="qw-row-copy">
                        <strong>开场播放频次</strong>
                        <small>按会话、每日首次或每次刷新触发开场动画</small>
                      </div>
                      <div class="qw-seg" data-control="introFrequency" role="radiogroup" aria-label="开场播放频次">
                        <button type="button" data-value="session">每次启动</button>
                        <button type="button" data-value="daily">每日首次</button>
                        <button type="button" data-value="always">每次刷新</button>
                      </div>
                    </div>
                  </div>
                </div>

                <div class="qw-sec">
                  <div class="qw-sec-head">
                    <span class="qw-sec-title">交互与氛围动效</span>
                    <span class="qw-sec-sub">每一项均可独立开关，实时生效</span>
                  </div>
                  <div class="qw-card">
                    <div class="qw-row">
                      <div class="qw-row-copy">
                        <strong>点击鼠标特效动效</strong>
                        <small>点击页面时绽放主题星芒粒子与微光涟漪反馈，不喜欢可随时独立关闭</small>
                      </div>
                      <label class="qw-switch">
                        <input type="checkbox" data-control="clickEffects" />
                        <span class="qw-switch-track"></span>
                      </label>
                    </div>
                    <div class="qw-row">
                      <div class="qw-row-copy">
                        <strong>背景粒子与鼠标光轨</strong>
                        <small>悬浮环境星尘与柔和光标拖尾，自动避让输入与阅读焦点</small>
                      </div>
                      <label class="qw-switch">
                        <input type="checkbox" data-control="particlesEnabled" />
                        <span class="qw-switch-track"></span>
                      </label>
                    </div>
                    <div class="qw-row">
                      <div class="qw-row-copy">
                        <strong>2.5D 视差与呼吸活感</strong>
                        <small>壁纸景深微视差与氛围微光呼吸，赋予工作台细腻空间层次</small>
                      </div>
                      <label class="qw-switch">
                        <input type="checkbox" data-control="parallaxEnabled" />
                        <span class="qw-switch-track"></span>
                      </label>
                    </div>
                  </div>
                </div>
              </section>

              <!-- TAB 3: 视觉精调 -->
              <section class="qw-tab-pane" data-pane="tuning" aria-label="视觉精调">
                <div class="qw-tuning-notice" data-role="tuning-native-notice">
                  <span>当前选择的是「原版千问」，视觉精调仅作用于主题皮肤。</span>
                  <button type="button" class="qw-btn qw-btn-primary qw-btn-sm" data-action="switch-first-skin">切换到主题皮肤</button>
                </div>

                <div class="qw-tuning-wrap" data-role="tuning-wrap">
                  <div class="qw-sec">
                    <div class="qw-sec-head">
                      <span class="qw-sec-title">壁纸、毛玻璃与阅读保护</span>
                      <span class="qw-sec-sub" data-role="tuning-skin-label">正在精调：青花星穹</span>
                    </div>
                    <div class="qw-slider-grid">
                      <label class="qw-slider-card">
                        <span class="qw-slider-head">
                          <span class="qw-slider-label">壁纸显示透明度</span>
                          <span class="qw-slider-val" data-readout="wpOpacity">86%</span>
                        </span>
                        <input class="qw-range" type="range" min="10" max="100" step="1" data-control="wpOpacity" />
                      </label>

                      <label class="qw-slider-card">
                        <span class="qw-slider-head">
                          <span class="qw-slider-label">壁纸景深模糊</span>
                          <span class="qw-slider-val" data-readout="wpBlur">0 px</span>
                        </span>
                        <input class="qw-range" type="range" min="0" max="14" step="1" data-control="wpBlur" />
                      </label>

                      <label class="qw-slider-card">
                        <span class="qw-slider-head">
                          <span class="qw-slider-label">侧栏与输入框毛玻璃不透明度</span>
                          <span class="qw-slider-val" data-readout="surfaceOpacity">80%</span>
                        </span>
                        <input class="qw-range" type="range" min="45" max="98" step="1" data-control="surfaceOpacity" />
                      </label>

                      <label class="qw-slider-card">
                        <span class="qw-slider-head">
                          <span class="qw-slider-label">居中阅读保护柔雾 Scrim</span>
                          <span class="qw-slider-val" data-readout="scrimOpacity">72%</span>
                        </span>
                        <input class="qw-range" type="range" min="0" max="100" step="1" data-control="scrimOpacity" />
                      </label>

                      <label class="qw-slider-card is-wide">
                        <span class="qw-slider-head">
                          <span class="qw-slider-label">壁纸横向构图对齐</span>
                          <span class="qw-slider-val" data-readout="wpPosX">82%</span>
                        </span>
                        <input class="qw-range" type="range" min="35" max="100" step="1" data-control="wpPosX" />
                      </label>
                    </div>
                  </div>

                  <div class="qw-sec">
                    <div class="qw-sec-head">
                      <span class="qw-sec-title">强调色与组件气质</span>
                      <span class="qw-sec-sub">实时改写 --ty-theme-primary 与圆角比例</span>
                    </div>
                    <div class="qw-card">
                      <div class="qw-row">
                        <div class="qw-row-copy">
                          <strong>主按钮与强调色</strong>
                          <small>选择预设主题色或通过取色器自由定制</small>
                        </div>
                        <div class="qw-swatches" data-role="accent-swatches"></div>
                      </div>
                      <div class="qw-row">
                        <div class="qw-row-copy">
                          <strong>组件圆角气质</strong>
                          <small>调整侧栏、卡片、输入框与胶囊按钮的几何边角</small>
                        </div>
                        <div class="qw-seg" data-control="radiusStyle" role="radiogroup" aria-label="组件圆角气质">
                          <button type="button" data-value="sharp">机能直角</button>
                          <button type="button" data-value="balanced">经典平衡</button>
                          <button type="button" data-value="soft">柔和萌系</button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div class="qw-sec">
                    <div class="qw-sec-head">
                      <span class="qw-sec-title">右下角大小姐陪伴挂件</span>
                      <span class="qw-sec-sub">独立 Shadow DOM 层，点击可交互</span>
                    </div>
                    <div class="qw-card">
                      <div class="qw-row">
                        <div class="qw-row-copy">
                          <strong>挂件形态</strong>
                          <small>默认隐藏保持纯净办公视野，可按喜好开启 Q 版或正比立绘</small>
                        </div>
                        <div class="qw-seg" data-control="mascotMode" role="radiogroup" aria-label="挂件形态">
                          <button type="button" data-value="none">隐藏</button>
                          <button type="button" data-value="chibi">官方 Q 版</button>
                          <button type="button" data-value="fullbody">正比立绘</button>
                        </div>
                      </div>
                      <div class="qw-row" data-role="mascot-opacity-row">
                        <div class="qw-row-copy">
                          <strong>挂件透明度</strong>
                          <small>柔和调整立绘存在感，避免干扰长文阅读</small>
                        </div>
                        <div style="display:flex;align-items:center;gap:10px;width:min(240px,46%);">
                          <input class="qw-range" type="range" min="20" max="100" step="1" data-control="mascotOpacity" />
                          <span class="qw-slider-val" data-readout="mascotOpacity">90%</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div class="qw-sec">
                    <div class="qw-sec-head">
                      <span class="qw-sec-title">WCAG AA 实时对比度质检</span>
                      <span class="qw-sec-sub">自动监测正文、次级文本与主按钮可读性</span>
                    </div>
                    <div class="qw-contrast-grid" data-role="contrast-grid">
                      <div class="qw-contrast-item" data-contrast="primary">
                        <div class="qw-contrast-top">
                          <span class="qw-contrast-name">主正文文字</span>
                          <span class="qw-contrast-grade is-pass" data-c-grade="primary">AAA</span>
                        </div>
                        <div class="qw-contrast-ratio" data-c-ratio="primary">-- : 1</div>
                        <div class="qw-contrast-bar" data-c-bar="primary"><i style="width:85%"></i></div>
                      </div>
                      <div class="qw-contrast-item" data-contrast="secondary">
                        <div class="qw-contrast-top">
                          <span class="qw-contrast-name">次级说明文字</span>
                          <span class="qw-contrast-grade is-pass" data-c-grade="secondary">AA</span>
                        </div>
                        <div class="qw-contrast-ratio" data-c-ratio="secondary">-- : 1</div>
                        <div class="qw-contrast-bar" data-c-bar="secondary"><i style="width:70%"></i></div>
                      </div>
                      <div class="qw-contrast-item" data-contrast="button">
                        <div class="qw-contrast-top">
                          <span class="qw-contrast-name">主按钮前景色</span>
                          <span class="qw-contrast-grade is-pass" data-c-grade="button">AA</span>
                        </div>
                        <div class="qw-contrast-ratio" data-c-ratio="button">-- : 1</div>
                        <div class="qw-contrast-bar" data-c-bar="button"><i style="width:72%"></i></div>
                      </div>
                    </div>

                    <div class="qw-tuning-actions">
                      <button type="button" class="qw-btn qw-btn-ghost" data-action="reset-skin">
                        ${ICONS.reset}
                        <span>恢复该皮肤默认参数</span>
                      </button>
                      <button type="button" class="qw-btn qw-btn-ghost" data-action="export-skin">
                        ${ICONS.download}
                        <span>导出 skin.json</span>
                      </button>
                      <button type="button" class="qw-btn qw-btn-gold-outline" data-action="export-skin-zip">
                        ${ICONS.pack}
                        <span>打包导出 .qwskin.zip</span>
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              <!-- TAB 4: 兼容与安全 -->
              <section class="qw-tab-pane" data-pane="safety" aria-label="兼容与安全">
                <div class="qw-sec">
                  <div class="qw-sec-head">
                    <span class="qw-sec-title">页面入口控制</span>
                    <span class="qw-sec-sub">极简无打扰设计</span>
                  </div>
                  <div class="qw-card">
                    <div class="qw-row">
                      <div class="qw-row-copy">
                        <strong>在千问界面内显示换肤设置入口按钮</strong>
                        <small>左下角悬浮徽章（可沿左边缘上下拖拽避让内容）；关闭后仍可用快捷键随时唤起</small>
                      </div>
                      <label class="qw-switch">
                        <input type="checkbox" data-control="showEntryButton" />
                        <span class="qw-switch-track"></span>
                      </label>
                    </div>
                  </div>
                </div>

                <div class="qw-sec">
                  <div class="qw-sec-head">
                    <span class="qw-sec-title">全局快捷键与应急回退</span>
                    <span class="qw-sec-sub">任何时候都能 1 秒掌控或安全退出</span>
                  </div>
                  <div class="qw-card qw-kbd-list">
                    <div class="qw-kbd-row">
                      <div class="qw-row-copy">
                        <strong>随时唤起 / 关闭皮肤设置中心</strong>
                        <small>在千问任意页面全局生效，不受弹窗或 DOM 改版影响</small>
                      </div>
                      <div class="qw-kbd-group">
                        <kbd class="qw-kbd">${primaryOpenKbd}</kbd>
                        <span class="qw-kbd-alt">/ ${altOpenKbd}</span>
                      </div>
                    </div>
                    <div class="qw-kbd-row">
                      <div class="qw-row-copy">
                        <strong>紧急关闭皮肤并回退原版千问</strong>
                        <small>极端改版或排查界面异常时的最高优先级安全阀</small>
                      </div>
                      <div class="qw-kbd-group">
                        <kbd class="qw-kbd">${primaryOffKbd}</kbd>
                        <span class="qw-kbd-alt">/ ${altOffKbd}</span>
                      </div>
                    </div>
                    <div class="qw-kbd-row">
                      <div class="qw-row-copy">
                        <strong>URL 安全模式（本次访问跳过皮肤）</strong>
                        <small>在千问网址末尾加上参数即可临时纯原生启动，便于对照测试</small>
                      </div>
                      <div class="qw-kbd-group">
                        <kbd class="qw-kbd">?qw-skin=off</kbd>
                      </div>
                    </div>
                    <div class="qw-kbd-row">
                      <div class="qw-row-copy">
                        <strong>一键立即安全回退</strong>
                        <small>关闭皮肤总开关并移除全部视觉覆盖层，不丢失你的自定义参数</small>
                      </div>
                      <button type="button" class="qw-btn qw-btn-danger qw-btn-sm" data-action="emergency-disable">
                        ${ICONS.power}
                        <span>紧急关闭皮肤</span>
                      </button>
                    </div>
                  </div>
                </div>

                <div class="qw-sec">
                  <div class="qw-sec-head">
                    <span class="qw-sec-title">彻底卸载与本地缓存清理</span>
                    <span class="qw-sec-sub">随时零残留退出，不改动千问本体</span>
                  </div>
                  <div class="qw-card qw-kbd-list">
                    <div class="qw-kbd-row">
                      <div class="qw-row-copy">
                        <strong>${isDesktopCdp() ? '一键彻底卸载（删除全部文件）' : '清空全部皮肤数据并卸除当前页'}</strong>
                        <small>${isDesktopCdp()
                          ? '立即移除皮肤与 DIY 皮肤包、清空配置，停止自动换肤守护并删除 <code>~/.qianwen-skins</code> 下全部文件；千问恢复纯原版，本体不受影响'
                          : '立即删除本地保存的 DIY 自定义皮肤包与配置，移除当前页面所有皮肤层与悬浮按钮，恢复纯原版千问'}</small>
                      </div>
                      <button type="button" class="qw-btn qw-btn-danger qw-btn-sm" data-action="purge-teardown" data-role="purge-teardown-btn">
                        ${ICONS.trash}
                        <span>${isDesktopCdp() ? '彻底卸载' : '清空并卸除'}</span>
                      </button>
                    </div>
                    <div class="qw-kbd-row">
                      <div class="qw-row-copy">
                        <strong>彻底卸载桌面端皮肤插件与自动换肤守护</strong>
                        <small>双击 <code>~/.qianwen-skins/${IS_MAC ? 'uninstall-qianwen-skin.command' : IS_WIN ? 'uninstall-qianwen-skin.bat' : 'uninstall-qianwen-skin.sh'}</code>，或复制下方一键卸载命令执行（Chrome / Edge 网页版在 <code>chrome://extensions</code> 点「移除」即可）</small>
                      </div>
                      <button type="button" class="qw-btn qw-btn-ghost qw-btn-sm" data-action="copy-uninstall-cmd">
                        ${ICONS.copy}
                        <span>复制卸载命令</span>
                      </button>
                    </div>
                  </div>
                </div>

                <div class="qw-sec">
                  <div class="qw-sec-head">
                    <span class="qw-sec-title">抗千问升级保活机制</span>
                    <span class="qw-sec-sub">面向长期稳定运行的工程隔离设计</span>
                  </div>
                  <div class="qw-arch-grid">
                    <div class="qw-arch-card">
                      <div class="qw-arch-head">${ICONS.shield}<span>驻留于 .app 本体之外</span></div>
                      <p>以独立扩展机制加载，从不修改 <code>Qianwen.app</code> 程序包与签名。千问客户端自动更新后，插件零重装、自动保活。</p>
                    </div>
                    <div class="qw-arch-card">
                      <div class="qw-arch-head">${ICONS.code}<span>仅覆写 --ty-* 语义 Token</span></div>
                      <p>严格绑定 <code>@ali/qianwen-theme</code> 语义设计变量，零依赖 Webpack 打包随机哈希类名，前端重构也不失效。</p>
                    </div>
                    <div class="qw-arch-card">
                      <div class="qw-arch-head">${ICONS.layers}<span>Shadow DOM 完全隔离</span></div>
                      <p>开场动画层、本设置控制中心、立绘挂件与悬浮入口全部封装在独立 Shadow DOM 中，互不污染样式与事件流。</p>
                    </div>
                    <div class="qw-arch-card">
                      <div class="qw-arch-head">${ICONS.motion}<span>多入口自愈挂载</span></div>
                      <p>结合快捷键、千问原生设置菜单语义探测注入与左下角悬浮徽章兜底，即使菜单改版也永不失联。</p>
                    </div>
                  </div>
                </div>
              </section>
            </main>
          </div>

          <!-- Import Preview & Rename Modal -->
          <div class="qw-import-backdrop" data-role="import-backdrop" aria-hidden="true">
            <div class="qw-import-modal" role="dialog" aria-modal="true" aria-label="预览并导入皮肤包">
              <div class="qw-import-head">
                <h3>预览并导入皮肤包</h3>
                <button type="button" class="qw-close-btn" data-action="close-import-modal" aria-label="取消导入">
                  ${ICONS.close}
                </button>
              </div>
              <div class="qw-import-preview-card" data-role="import-preview-card"></div>
              <ul class="qw-import-warn-list" data-role="import-warn-list" style="display:none;"></ul>
              <div class="qw-import-field">
                <label for="qw-import-name-input">皮肤显示名称（导入后可随时切换或删除）</label>
                <input id="qw-import-name-input" type="text" class="qw-import-input" data-role="import-name-input" maxlength="40" placeholder="给这套皮肤起个名字..." />
              </div>
              <div class="qw-import-foot">
                <button type="button" class="qw-btn qw-btn-ghost qw-btn-sm" data-action="close-import-modal">取消</button>
                <button type="button" class="qw-btn qw-btn-primary qw-btn-sm" data-action="confirm-import-pack" data-role="import-confirm-btn">
                  ${ICONS.check}
                  <span>确认导入并立即启用</span>
                </button>
              </div>
            </div>
          </div>

          <!-- Inline Toast -->
          <div class="qw-toast" data-role="toast" role="status" aria-live="polite"></div>
        </div>
      </div>
    `;
  }

  // ================= Module State =================
  let runtime = null;
  let hostEl = null;
  let shadowRoot = null;
  let isOpen = false;
  let activeTab = 'skins';
  let unsubscribe = null;
  let lastCatalogSig = '';
  let lastAccentSkinSig = '';
  let toastTimer = null;
  let prevFocusedEl = null;
  let pendingSliderFrames = Object.create(null);
  let pendingImportPreview = null;
  let isImportingPack = false;
  let pendingDeleteId = '';
  let pendingDeleteTimer = null;
  let pendingPurgeConfirm = false;
  let pendingPurgeTimer = null;

  const refs = {};

  function safeResolveAsset(path) {
    if (!path) return '';
    try {
      if (runtime && typeof runtime.resolveAssetUrl === 'function') {
        return runtime.resolveAssetUrl(path);
      }
    } catch (_) {}
    return path;
  }

  function getActiveSkin(catalog, settings) {
    if (!Array.isArray(catalog) || !catalog.length) return null;
    const id = settings && settings.activeSkinId;
    return catalog.find(s => s && s.id === id) || catalog[0];
  }

  function getFirstThemedSkin(catalog) {
    if (!Array.isArray(catalog)) return null;
    return catalog.find(s => s && !isNativeSkin(s)) || null;
  }

  function getEffectiveAccent(skin, tuning) {
    const presets = (skin && (skin.accentPresets || skin.accents)) || FALLBACK_ACCENTS;
    const raw =
      (tuning && tuning.accent) ||
      (skin && skin.tokens && skin.tokens['--ty-theme-primary']) ||
      presets[0] ||
      '#e5b969';
    return normalizeHex(raw, '#e5b969');
  }

  function showToast(msg) {
    if (!refs.toast) return;
    refs.toast.textContent = msg;
    refs.toast.classList.add('is-show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (refs.toast) refs.toast.classList.remove('is-show');
    }, 2400);
  }

  function copyTextFallback(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(text).catch(() => legacyCopy(text));
    }
    return Promise.resolve(legacyCopy(text));
  }

  function legacyCopy(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0;';
      (document.body || document.documentElement).appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    } catch (_) {}
  }

  function triggerDownload(filename, content) {
    try {
      const blob = content instanceof Blob ? content : new Blob([content], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.style.display = 'none';
      (document.body || document.documentElement).appendChild(a);
      a.click();
      setTimeout(() => {
        a.remove();
        URL.revokeObjectURL(url);
      }, 30000);
    } catch (_) {}
  }

  function formatSizeShort(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function closeImportModal() {
    if (pendingImportPreview && pendingImportPreview.previewWallpaperUrl) {
      try {
        URL.revokeObjectURL(pendingImportPreview.previewWallpaperUrl);
      } catch (_) {}
    }
    pendingImportPreview = null;
    if (refs.importBackdrop) {
      refs.importBackdrop.classList.remove('is-open');
      refs.importBackdrop.setAttribute('aria-hidden', 'true');
    }
  }

  function openImportModal(inspected) {
    closeImportModal();
    pendingImportPreview = inspected;
    if (!refs.importBackdrop || !refs.importPreviewCard) return;

    const m = inspected.manifest;
    const sw = inspected.swatch || {};
    const groundLabel = m.baseGround === 'light' ? '浅色底' : '暗色底';
    const formatLabel = inspected.format === 'zip' ? '.qwskin.zip' : '.json';
    const contrastPass = inspected.contrast && inspected.contrast.passed;
    const contrastBadge = contrastPass
      ? `<span class="qw-import-badge is-pass">${ICONS.check}<span>WCAG 对比度达标 (${inspected.contrast.primary}:1)</span></span>`
      : `<span class="qw-import-badge is-warn">${ICONS.warn}<span>${((inspected.contrast && inspected.contrast.warnings) || []).filter(w => /对比度/.test(w)).length || 1} 项对比度偏低</span></span>`;

    const thumbHtml = inspected.previewWallpaperUrl
      ? `<div class="qw-import-thumb" style="background:${escapeHtml(sw.background || '#0e1224')};"><img src="${escapeHtml(inspected.previewWallpaperUrl)}" alt="" /></div>`
      : `<div class="qw-import-thumb" style="background:${escapeHtml(sw.background || '#0e1224')};">
           <span style="display:flex;flex-direction:column;gap:4px;padding:12px 6px;background:${escapeHtml(sw.sidebar || '#090c1a')};">
             <span style="height:3px;border-radius:99px;background:${escapeHtml(sw.textPrimary || '#fff')};opacity:0.45;"></span>
             <span style="height:3px;width:70%;border-radius:99px;background:${escapeHtml(sw.textSecondary || '#aaa')};opacity:0.35;"></span>
           </span>
           <span style="display:flex;flex-direction:column;gap:5px;padding:12px 9px;background:${escapeHtml(sw.background || '#0e1224')};">
             <span style="height:3px;width:55%;border-radius:99px;background:${escapeHtml(sw.textPrimary || '#fff')};opacity:0.65;"></span>
             <span style="height:18px;border-radius:6px;background:${escapeHtml(sw.card || '#161e3d')};border:1px solid ${escapeHtml(sw.accent || '#e5b969')};opacity:0.9;"></span>
             <span style="width:12px;height:12px;border-radius:50%;margin-top:auto;align-self:flex-end;background:${escapeHtml(sw.accent || '#e5b969')};"></span>
           </span>
         </div>`;

    const assets = inspected.bundledAssets || [];
    const assetText = assets.length > 0
      ? `内含 ${assets.length} 个图片素材：${assets.map(a => `${a.filename} (${formatSizeShort(a.size)})`).join('、')}`
      : '纯配色清单（无内置图片素材，可正常启用）';

    refs.importPreviewCard.innerHTML = `
      ${thumbHtml}
      <div class="qw-import-meta">
        <div class="qw-import-badges">
          <span class="qw-import-badge">${groundLabel}</span>
          <span class="qw-import-badge">${formatLabel}</span>
          ${contrastBadge}
        </div>
        <p class="qw-import-desc">${escapeHtml(m.description || m.subtitle || '')}</p>
        <div class="qw-import-assets">${ICONS.image}<span>${escapeHtml(assetText)}</span></div>
      </div>
    `;

    if (refs.importWarnList) {
      const warns = (inspected.contrast && inspected.contrast.warnings) || [];
      if (warns.length > 0) {
        refs.importWarnList.innerHTML = warns.map(w => `<li>• ${escapeHtml(w)}</li>`).join('');
        refs.importWarnList.style.display = 'block';
      } else {
        refs.importWarnList.style.display = 'none';
      }
    }

    if (refs.importNameInput) {
      refs.importNameInput.value = m.name || m.id || '我的皮肤';
    }

    refs.importBackdrop.classList.add('is-open');
    refs.importBackdrop.setAttribute('aria-hidden', 'false');
    requestAnimationFrame(() => {
      if (refs.importNameInput) {
        refs.importNameInput.focus();
        refs.importNameInput.select();
      }
    });
  }

  async function handleInspectInput(input, filename = '') {
    if (!runtime || typeof runtime.inspectSkinPack !== 'function') {
      showToast('当前环境未加载皮肤包解析引擎');
      return;
    }
    try {
      const inspected = await runtime.inspectSkinPack(input, filename);
      openImportModal(inspected);
    } catch (err) {
      showToast(`导入预检失败：${(err && err.message) || err}`);
    }
  }

  function updateRangeFill(input) {
    if (!input) return;
    const min = Number(input.min || 0);
    const max = Number(input.max || 100);
    const val = Number(input.value || 0);
    const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
    input.style.setProperty('--pct', clamp(pct, 0, 100).toFixed(1) + '%');
  }

  function setSliderValue(key, numericVal, formattedText) {
    const input = refs.sliders[key];
    const readout = refs.readouts[key];
    if (input && shadowRoot.activeElement !== input) {
      input.value = String(numericVal);
    }
    if (input) updateRangeFill(input);
    if (readout) readout.textContent = formattedText;
  }

  function setSegmentedActive(container, activeValue) {
    if (!container) return;
    const btns = container.querySelectorAll('button[data-value]');
    for (let i = 0; i < btns.length; i++) {
      const b = btns[i];
      const on = b.getAttribute('data-value') === String(activeValue);
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    }
  }

  function setActiveTab(tabId) {
    activeTab = tabId;
    if (!shadowRoot) return;
    const tabs = shadowRoot.querySelectorAll('.qw-tab-btn[data-tab]');
    for (let i = 0; i < tabs.length; i++) {
      const btn = tabs[i];
      const on = btn.getAttribute('data-tab') === tabId;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    }
    const panes = shadowRoot.querySelectorAll('.qw-tab-pane[data-pane]');
    for (let i = 0; i < panes.length; i++) {
      const pane = panes[i];
      pane.classList.toggle('is-active', pane.getAttribute('data-pane') === tabId);
    }
    if (refs.content) refs.content.scrollTop = 0;
  }

  function buildSkinCardHtml(skin, index) {
    const native = isNativeSkin(skin);
    const isCustom = !!skin.isCustom;
    const code = isCustom ? 'DIY' : formatSkinCode(skin, index);
    const ground = skin.baseGround || skin.ground || (native ? 'light' : 'dark');
    const groundLabel = ground === 'light' ? '浅色' : '暗色';
    const rawWp = (skin.assets && skin.assets.wallpaper) || skin.wallpaper || '';
    const wpUrl = rawWp ? safeResolveAsset(rawWp) : '';
    const accent = normalizeHex(
      (skin.tokens && skin.tokens['--ty-theme-primary']) ||
        (skin.accentPresets && skin.accentPresets[0]) ||
        '#e5b969',
      '#e5b969'
    );
    const baseBg = (skin.tokens && skin.tokens['--ty-background-base']) || '#0e1224';
    const sidebarBg = (skin.tokens && skin.tokens['--ty-background-pc-sidebar']) || '#090c1a';
    const cardBg = (skin.tokens && skin.tokens['--ty-background-card']) || '#161e3d';
    const wpPosX = skin.defaults && Number.isFinite(Number(skin.defaults.wpPosX)) ? Number(skin.defaults.wpPosX) : 82;

    let thumbInner = '';
    if (native) {
      thumbInner = `
        <div class="qw-native-preview" aria-hidden="true">
          <div class="qw-native-side">
            <span class="qw-native-bar" style="width:66%;background:#cbd3e6;"></span>
            <span class="qw-native-bar" style="width:88%;"></span>
            <span class="qw-native-bar" style="width:72%;"></span>
            <span class="qw-native-bar" style="width:54%;margin-top:auto;"></span>
          </div>
          <div class="qw-native-main">
            <span class="qw-native-bar" style="width:46%;height:7px;background:#2a3145;"></span>
            <div class="qw-native-pill"><span class="qw-native-dot"></span></div>
          </div>
        </div>
      `;
    } else if (!wpUrl) {
      thumbInner = `
        <div class="qw-native-preview" aria-hidden="true" style="background:${escapeHtml(baseBg)};">
          <div class="qw-native-side" style="background:${escapeHtml(sidebarBg)};border-color:${escapeHtml(accent)}33;">
            <span class="qw-native-bar" style="width:66%;background:${escapeHtml(accent)};opacity:0.8;"></span>
            <span class="qw-native-bar" style="width:84%;background:${escapeHtml(cardBg)};"></span>
            <span class="qw-native-bar" style="width:64%;background:${escapeHtml(cardBg)};"></span>
          </div>
          <div class="qw-native-main" style="background:${escapeHtml(baseBg)};">
            <span class="qw-native-bar" style="width:52%;height:7px;background:${escapeHtml(accent)};opacity:0.85;"></span>
            <div class="qw-native-pill" style="background:${escapeHtml(cardBg)};border-color:${escapeHtml(accent)}55;">
              <span class="qw-native-dot" style="background:${escapeHtml(accent)};"></span>
            </div>
          </div>
        </div>
      `;
    } else {
      thumbInner = `
        <img src="${escapeHtml(wpUrl)}" alt="" loading="lazy" decoding="async" style="object-position:${clamp(wpPosX, 0, 100)}% 24%;" />
        <div class="qw-skin-thumb-vignette"></div>
        <div class="qw-mini-ui ${ground === 'light' ? 'is-light' : ''}" aria-hidden="true">
          <div class="qw-mini-lines"><i></i><i></i></div>
          <span class="qw-mini-accent" style="background:${escapeHtml(accent)};"></span>
        </div>
      `;
    }

    const badgeHtml = skin.badge && skin.badge !== code
      ? `<span class="qw-chip ${native ? 'qw-chip-code' : 'qw-chip-gold'}">${escapeHtml(skin.badge)}</span>`
      : '';

    const cardBtn = `
      <button type="button" class="qw-skin-card ${native ? 'is-native' : ''}" data-skin-id="${escapeHtml(skin.id)}" style="${isCustom ? 'padding-bottom:30px;' : ''}">
        <div class="qw-skin-thumb" style="background:${escapeHtml(baseBg)};">
          ${thumbInner}
          <div class="qw-thumb-top">
            <div class="qw-thumb-tags">
              <span class="qw-chip">${escapeHtml(code)}</span>
              ${badgeHtml}
            </div>
            <span class="qw-active-pill">${ICONS.check}<span>使用中</span></span>
          </div>
        </div>
        <div class="qw-skin-info">
          <div class="qw-skin-name-row">
            <span class="qw-skin-name">${escapeHtml(skin.name || skin.id)}</span>
            <span class="qw-ground-tag">${groundLabel}</span>
          </div>
          <span class="qw-skin-sub">${escapeHtml(skin.subtitle || (native ? '千问原生默认视觉' : '声明式主题皮肤'))}</span>
          <p class="qw-skin-desc">${escapeHtml(skin.description || '')}</p>
        </div>
      </button>
    `;

    if (!isCustom) return cardBtn;

    const confirming = pendingDeleteId === skin.id;
    return `
      <div class="qw-skin-card-wrap">
        ${cardBtn}
        <div class="qw-skin-card-tools">
          <button type="button" class="qw-card-tool-btn" data-action="export-custom-zip" data-target-id="${escapeHtml(skin.id)}" title="打包导出 .qwskin.zip">
            ${ICONS.pack}<span>导出</span>
          </button>
          <button type="button" class="qw-card-tool-btn is-danger ${confirming ? 'is-confirm' : ''}" data-action="delete-custom-skin" data-target-id="${escapeHtml(skin.id)}" title="删除此自定义皮肤">
            ${ICONS.trash}<span>${confirming ? '再点确认删除' : '删除'}</span>
          </button>
        </div>
      </div>
    `;
  }

  function renderSkinCatalog(catalog) {
    const grid = refs.skinGrid;
    if (!grid) return;

    const builtinList = [];
    const customList = [];
    for (let i = 0; i < catalog.length; i++) {
      const skin = catalog[i];
      if (!skin || !skin.id) continue;
      if (skin.isCustom) customList.push(skin);
      else builtinList.push(skin);
    }

    grid.innerHTML = builtinList.map((s, idx) => buildSkinCardHtml(s, idx)).join('');

    if (refs.customSkinGrid) {
      refs.customSkinGrid.innerHTML = customList.map((s, idx) => buildSkinCardHtml(s, idx)).join('');
      refs.customSkinGrid.style.display = customList.length > 0 ? 'grid' : 'none';
    }
    if (refs.customEmpty) {
      refs.customEmpty.style.display = customList.length > 0 ? 'none' : 'flex';
    }
  }

  function renderAccentSwatches(skin, currentAccent) {
    const container = refs.accentSwatches;
    if (!container) return;

    const presets = (skin && (skin.accentPresets || skin.accents)) || FALLBACK_ACCENTS;
    const normCurrent = normalizeHex(currentAccent, '#e5b969');
    const skinSig = (skin ? skin.id : 'none') + ':' + presets.join(',');

    if (lastAccentSkinSig !== skinSig) {
      lastAccentSkinSig = skinSig;
      const swatchesHtml = presets
        .map(hex => {
          const h = normalizeHex(hex, '#e5b969');
          return `
            <button type="button" class="qw-swatch" data-accent="${escapeHtml(h)}" style="background:${escapeHtml(h)};" title="强调色 ${escapeHtml(h.toUpperCase())}" aria-label="选择强调色 ${escapeHtml(h)}">
              <span class="qw-swatch-check">${ICONS.check}</span>
            </button>
          `;
        })
        .join('');

      container.innerHTML = `
        ${swatchesHtml}
        <label class="qw-color-custom" title="自定义强调色">
          <span class="qw-color-dot" data-role="custom-color-dot" style="background:${escapeHtml(normCurrent)};">${ICONS.pipette}</span>
          <span data-role="custom-color-hex">${escapeHtml(normCurrent.toUpperCase())}</span>
          <input type="color" data-control="accentColor" value="${escapeHtml(normCurrent)}" aria-label="自定义强调色" />
        </label>
      `;
    }

    // Update active states in-place without destroying <input type="color">
    const btns = container.querySelectorAll('.qw-swatch[data-accent]');
    for (let i = 0; i < btns.length; i++) {
      const b = btns[i];
      b.classList.toggle('is-active', b.getAttribute('data-accent') === normCurrent);
    }
    const dot = container.querySelector('[data-role="custom-color-dot"]');
    const hexEl = container.querySelector('[data-role="custom-color-hex"]');
    const picker = container.querySelector('input[data-control="accentColor"]');
    if (dot) dot.style.background = normCurrent;
    if (hexEl) hexEl.textContent = normCurrent.toUpperCase();
    if (picker && shadowRoot.activeElement !== picker) {
      picker.value = normCurrent;
    }
  }

  function updateContrastReadout(skin, tuning) {
    let scores = null;
    try {
      if (runtime && typeof runtime.computeContrast === 'function' && skin) {
        scores = runtime.computeContrast(skin, tuning);
      }
    } catch (_) {
      scores = null;
    }

    const keys = [
      { key: 'primary', minAA: 4.5, minAAA: 7.0, allowLarge: false },
      { key: 'secondary', minAA: 4.5, minAAA: 7.0, allowLarge: true },
      { key: 'button', minAA: 4.5, minAAA: 7.0, allowLarge: true }
    ];

    for (let i = 0; i < keys.length; i++) {
      const cfg = keys[i];
      const raw = scores && Number(scores[cfg.key]);
      const valid = Number.isFinite(raw) && raw > 0;
      const ratioEl = shadowRoot.querySelector(`[data-c-ratio="${cfg.key}"]`);
      const gradeEl = shadowRoot.querySelector(`[data-c-grade="${cfg.key}"]`);
      const barEl = shadowRoot.querySelector(`[data-c-bar="${cfg.key}"]`);
      const fillEl = barEl ? barEl.querySelector('i') : null;

      if (!valid) {
        if (ratioEl) ratioEl.textContent = '-- : 1';
        if (gradeEl) {
          gradeEl.textContent = '--';
          gradeEl.className = 'qw-contrast-grade is-pass';
        }
        if (fillEl) fillEl.style.width = '0%';
        continue;
      }

      if (ratioEl) ratioEl.textContent = `${raw.toFixed(1)} : 1`;

      let label = '偏低';
      let pass = false;
      if (raw >= cfg.minAAA) {
        label = 'AAA';
        pass = true;
      } else if (raw >= cfg.minAA) {
        label = 'AA';
        pass = true;
      } else if (cfg.allowLarge && raw >= 3.0) {
        label = 'AA 大字';
        pass = true;
      }

      if (gradeEl) {
        gradeEl.textContent = label;
        gradeEl.className = 'qw-contrast-grade ' + (pass ? 'is-pass' : 'is-warn');
      }
      if (barEl) {
        barEl.classList.toggle('is-warn', !pass);
      }
      if (fillEl) {
        fillEl.style.width = clamp((raw / 15) * 100, 8, 100).toFixed(1) + '%';
      }
    }
  }

  function scheduleOverride(skinId, key, value) {
    if (!runtime || typeof runtime.setSkinOverride !== 'function' || !skinId) return;
    if (pendingSliderFrames[key]) {
      cancelAnimationFrame(pendingSliderFrames[key]);
    }
    pendingSliderFrames[key] = requestAnimationFrame(() => {
      delete pendingSliderFrames[key];
      Promise.resolve(runtime.setSkinOverride(skinId, key, value)).catch(() => {});
    });
  }

  function commitOverrideNow(skinId, key, value) {
    if (!runtime || typeof runtime.setSkinOverride !== 'function' || !skinId) return;
    if (pendingSliderFrames[key]) {
      cancelAnimationFrame(pendingSliderFrames[key]);
      delete pendingSliderFrames[key];
    }
    Promise.resolve(runtime.setSkinOverride(skinId, key, value)).catch(() => {});
  }

  function handleWindowKeyDown(e) {
    if (!isOpen) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (pendingImportPreview) {
        closeImportModal();
        return;
      }
      close();
    }
  }

  function bindEvents() {
    // Backdrop click to close
    refs.overlay.addEventListener('mousedown', e => {
      if (e.target === refs.overlay) {
        close();
      }
    });

    // Prevent Qianwen global hotkeys from intercepting keys typed inside modal (except Escape & global Cmd/Ctrl+Shift+K/0)
    refs.dialog.addEventListener('keydown', e => {
      if (e.key === 'Escape') return;
      if ((e.metaKey || e.ctrlKey) && e.shiftKey) {
        const lower = (e.key || '').toLowerCase();
        if (lower === 'k' || e.code === 'KeyK' || e.code === 'Digit0' || e.key === '0' || e.key === ')') {
          return;
        }
      }
      e.stopPropagation();
    });

    // Click delegation inside Shadow DOM
    refs.dialog.addEventListener('click', e => {
      const target = e.target;
      if (!target || typeof target.closest !== 'function') return;

      // Tab buttons
      const tabBtn = target.closest('.qw-tab-btn[data-tab]');
      if (tabBtn) {
        setActiveTab(tabBtn.getAttribute('data-tab'));
        return;
      }

      // Action buttons
      const actionBtn = target.closest('[data-action]');
      if (actionBtn) {
        const action = actionBtn.getAttribute('data-action');
        if (action === 'close') {
          close();
          return;
        }
        if (action === 'enable-master' && runtime) {
          const catalog = runtime.getCatalog() || [];
          const settings = runtime.getSettings() || {};
          const firstReal = getFirstThemedSkin(catalog);
          const patch = { enabled: true };
          if (settings.activeSkinId === 'native' && firstReal) {
            patch.activeSkinId = firstReal.id;
          }
          Promise.resolve(runtime.updateSettings(patch)).then(() => {
            showToast('已重新开启千问主题皮肤');
          });
          return;
        }
        if (action === 'switch-first-skin' && runtime) {
          const firstReal = getFirstThemedSkin(runtime.getCatalog() || []);
          if (firstReal) {
            Promise.resolve(runtime.updateSettings({ enabled: true, activeSkinId: firstReal.id })).then(() => {
              showToast(`已切换至「${firstReal.name}」`);
            });
          }
          return;
        }
        if (action === 'play-intro' && runtime) {
          const catalog = runtime.getCatalog() || [];
          const settings = runtime.getSettings() || {};
          const active = getActiveSkin(catalog, settings);
          const targetSkin = active && !isNativeSkin(active) ? active : getFirstThemedSkin(catalog);
          close();
          if (typeof runtime.playIntro === 'function') {
            runtime.playIntro(targetSkin ? targetSkin.id : undefined);
          }
          return;
        }
        if (action === 'copy-authoring-prompt' && runtime) {
          const promptText =
            typeof runtime.getAuthoringPrompt === 'function' ? runtime.getAuthoringPrompt('zh') : '';
          if (promptText) {
            copyTextFallback(promptText).then(() => {
              showToast('已复制 AI 皮肤包制作提示词！贴给千问 / Claude / Codex 即可生成 .qwskin.zip');
            });
          }
          return;
        }
        if (action === 'trigger-import-pack') {
          if (refs.packFileInput) {
            refs.packFileInput.value = '';
            refs.packFileInput.click();
          }
          return;
        }
        if (action === 'toggle-paste-json') {
          if (refs.pasteBox) {
            const nextOpen = !refs.pasteBox.classList.contains('is-open');
            refs.pasteBox.classList.toggle('is-open', nextOpen);
            if (nextOpen && refs.pasteTextarea) {
              requestAnimationFrame(() => refs.pasteTextarea.focus());
            }
          }
          return;
        }
        if (action === 'inspect-pasted-json') {
          const text = refs.pasteTextarea ? refs.pasteTextarea.value.trim() : '';
          if (!text) {
            showToast('请先粘贴 AI 输出的 skin.json 内容');
            return;
          }
          handleInspectInput(text, 'pasted-skin.json');
          return;
        }
        if (action === 'close-import-modal') {
          closeImportModal();
          return;
        }
        if (action === 'confirm-import-pack' && runtime && pendingImportPreview) {
          if (isImportingPack) return;
          const chosenName = refs.importNameInput ? refs.importNameInput.value.trim() : '';
          if (!chosenName) {
            showToast('请先输入皮肤名称');
            return;
          }
          isImportingPack = true;
          const confirmBtn = shadowRoot.querySelector('[data-role="import-confirm-btn"]');
          if (confirmBtn) confirmBtn.disabled = true;
          const inspected = pendingImportPreview;
          Promise.resolve(runtime.importSkinPack(inspected, { name: chosenName, activate: true }))
            .then(saved => {
              closeImportModal();
              if (refs.pasteBox) refs.pasteBox.classList.remove('is-open');
              if (refs.pasteTextarea) refs.pasteTextarea.value = '';
              lastCatalogSig = '';
              sync();
              showToast(`已导入并启用皮肤「${saved.name}」✨`);
            })
            .catch(err => {
              showToast(`导入保存失败：${(err && err.message) || err}`);
            })
            .finally(() => {
              isImportingPack = false;
              if (confirmBtn) confirmBtn.disabled = false;
            });
          return;
        }
        if (action === 'export-custom-zip' && runtime) {
          const targetId = actionBtn.getAttribute('data-target-id');
          if (targetId && typeof runtime.exportSkinPackZip === 'function') {
            Promise.resolve(runtime.exportSkinPackZip(targetId))
              .then(({ blob, filename }) => {
                triggerDownload(filename, blob);
                showToast(`已打包导出 ${filename}`);
              })
              .catch(err => {
                showToast(`打包导出失败：${(err && err.message) || err}`);
              });
          }
          return;
        }
        if (action === 'delete-custom-skin' && runtime) {
          const targetId = actionBtn.getAttribute('data-target-id');
          if (!targetId) return;
          if (pendingDeleteId !== targetId) {
            pendingDeleteId = targetId;
            if (pendingDeleteTimer) clearTimeout(pendingDeleteTimer);
            pendingDeleteTimer = setTimeout(() => {
              pendingDeleteId = '';
              lastCatalogSig = '';
              sync();
            }, 3500);
            lastCatalogSig = '';
            sync();
            return;
          }
          pendingDeleteId = '';
          if (pendingDeleteTimer) clearTimeout(pendingDeleteTimer);
          Promise.resolve(runtime.deleteCustomSkin(targetId))
            .then(() => {
              lastCatalogSig = '';
              sync();
              showToast('已删除自定义皮肤并释放本地图片缓存');
            })
            .catch(err => {
              showToast(`删除失败：${(err && err.message) || err}`);
            });
          return;
        }
        if (action === 'export-skin-zip' && runtime) {
          const active = getActiveSkin(runtime.getCatalog() || [], runtime.getSettings() || {});
          if (active && !isNativeSkin(active) && typeof runtime.exportSkinPackZip === 'function') {
            Promise.resolve(runtime.exportSkinPackZip(active.id))
              .then(({ blob, filename }) => {
                triggerDownload(filename, blob);
                showToast(`已打包导出完整皮肤包 ${filename}`);
              })
              .catch(err => {
                showToast(`打包导出失败：${(err && err.message) || err}`);
              });
          }
          return;
        }
        if (action === 'reset-skin' && runtime) {
          const active = getActiveSkin(runtime.getCatalog() || [], runtime.getSettings() || {});
          if (active && !isNativeSkin(active) && typeof runtime.resetSkinOverrides === 'function') {
            Promise.resolve(runtime.resetSkinOverrides(active.id)).then(() => {
              showToast(`已恢复「${active.name}」默认视觉参数`);
            });
          }
          return;
        }
        if (action === 'export-skin' && runtime) {
          const active = getActiveSkin(runtime.getCatalog() || [], runtime.getSettings() || {});
          if (active && typeof runtime.exportSkinJson === 'function') {
            const jsonText = runtime.exportSkinJson(active.id);
            const filename = `qwen-skin-${active.id}.json`;
            triggerDownload(filename, jsonText);
            copyTextFallback(jsonText).then(() => {
              showToast(`已复制并下载 ${filename}`);
            });
          }
          return;
        }
        if (action === 'emergency-disable' && runtime) {
          if (typeof runtime.emergencyDisable === 'function') {
            Promise.resolve(runtime.emergencyDisable()).then(() => {
              showToast('已紧急关闭皮肤并回退至原版千问');
            });
          } else {
            Promise.resolve(runtime.updateSettings({ enabled: false })).then(() => {
              showToast('已关闭皮肤并回退至原版千问');
            });
          }
          return;
        }
        if (action === 'copy-uninstall-cmd') {
          copyTextFallback(UNINSTALL_CMD).then(() => {
            showToast(`已复制一键卸载命令：${UNINSTALL_CMD}`);
          });
          return;
        }
        if (action === 'purge-teardown' && runtime) {
          const btn = shadowRoot.querySelector('[data-role="purge-teardown-btn"]');
          if (!pendingPurgeConfirm) {
            pendingPurgeConfirm = true;
            if (btn) btn.querySelector('span').textContent = isDesktopCdp() ? '确认彻底卸载？' : '确认清空并卸除？';
            if (pendingPurgeTimer) clearTimeout(pendingPurgeTimer);
            pendingPurgeTimer = setTimeout(() => {
              pendingPurgeConfirm = false;
              const b = shadowRoot && shadowRoot.querySelector('[data-role="purge-teardown-btn"]');
              if (b && b.querySelector('span')) b.querySelector('span').textContent = isDesktopCdp() ? '彻底卸载' : '清空并卸除';
            }, 4000);
            return;
          }
          pendingPurgeConfirm = false;
          if (pendingPurgeTimer) clearTimeout(pendingPurgeTimer);
          if (typeof runtime.teardownFromPage === 'function') {
            Promise.resolve(runtime.teardownFromPage({ purgeData: true, showNotice: true, requestUninstall: isDesktopCdp() })).catch(() => {});
          }
          return;
        }
      }

      // Skin selection card
      const skinCard = target.closest('.qw-skin-card[data-skin-id]');
      if (skinCard && runtime) {
        const skinId = skinCard.getAttribute('data-skin-id');
        const catalog = runtime.getCatalog() || [];
        const picked = catalog.find(s => s && s.id === skinId);
        if (!picked) return;
        const patch = isNativeSkin(picked)
          ? { activeSkinId: picked.id }
          : { enabled: true, activeSkinId: picked.id };
        Promise.resolve(runtime.updateSettings(patch)).then(() => {
          showToast(`已切换方案：${picked.name || picked.id}`);
        });
        return;
      }

      // Accent preset swatch
      const swatchBtn = target.closest('.qw-swatch[data-accent]');
      if (swatchBtn && runtime) {
        const hex = swatchBtn.getAttribute('data-accent');
        const active = getActiveSkin(runtime.getCatalog() || [], runtime.getSettings() || {});
        if (active && !isNativeSkin(active) && hex) {
          commitOverrideNow(active.id, 'accent', hex);
        }
        return;
      }

      // Segmented controls
      const segBtn = target.closest('.qw-seg button[data-value]');
      if (segBtn && runtime) {
        const segGroup = segBtn.closest('.qw-seg[data-control]');
        if (!segGroup) return;
        const ctrl = segGroup.getAttribute('data-control');
        const val = segBtn.getAttribute('data-value');
        if (ctrl === 'introFrequency') {
          Promise.resolve(runtime.updateSettings({ introFrequency: val })).catch(() => {});
          return;
        }
        const active = getActiveSkin(runtime.getCatalog() || [], runtime.getSettings() || {});
        if (active && !isNativeSkin(active)) {
          if (ctrl === 'radiusStyle' || ctrl === 'mascotMode') {
            commitOverrideNow(active.id, ctrl, val);
          }
        }
      }
    });

    // Checkbox / toggle changes
    refs.dialog.addEventListener('change', e => {
      const el = e.target;
      if (!el || !runtime) return;
      const ctrl = el.getAttribute('data-control');
      if (!ctrl) return;

      if (el.type === 'checkbox') {
        const checked = !!el.checked;
        if (ctrl === 'enabled') {
          const catalog = runtime.getCatalog() || [];
          const settings = runtime.getSettings() || {};
          const patch = { enabled: checked };
          if (checked && settings.activeSkinId === 'native') {
            const firstReal = getFirstThemedSkin(catalog);
            if (firstReal) patch.activeSkinId = firstReal.id;
          }
          Promise.resolve(runtime.updateSettings(patch)).then(() => {
            showToast(checked ? '已开启千问主题皮肤' : '已关闭皮肤，回退原版千问');
          });
          return;
        }
        if (
          ctrl === 'introEnabled' ||
          ctrl === 'clickEffects' ||
          ctrl === 'particlesEnabled' ||
          ctrl === 'parallaxEnabled' ||
          ctrl === 'showEntryButton'
        ) {
          const patch = {};
          patch[ctrl] = checked;
          Promise.resolve(runtime.updateSettings(patch)).catch(() => {});
          return;
        }
      }

      if (el.type === 'color' && ctrl === 'accentColor') {
        const active = getActiveSkin(runtime.getCatalog() || [], runtime.getSettings() || {});
        if (active && !isNativeSkin(active)) {
          commitOverrideNow(active.id, 'accent', el.value);
        }
        return;
      }

      if (el.type === 'range') {
        handleSliderEvent(el, ctrl, true);
      }
    });

    // Live slider & color picker input events
    refs.dialog.addEventListener('input', e => {
      const el = e.target;
      if (!el || !runtime) return;
      const ctrl = el.getAttribute('data-control');
      if (!ctrl) return;

      if (el.type === 'range') {
        handleSliderEvent(el, ctrl, false);
        return;
      }

      if (el.type === 'color' && ctrl === 'accentColor') {
        const active = getActiveSkin(runtime.getCatalog() || [], runtime.getSettings() || {});
        if (active && !isNativeSkin(active)) {
          const dot = shadowRoot.querySelector('[data-role="custom-color-dot"]');
          const hexEl = shadowRoot.querySelector('[data-role="custom-color-hex"]');
          if (dot) dot.style.background = el.value;
          if (hexEl) hexEl.textContent = el.value.toUpperCase();
          scheduleOverride(active.id, 'accent', el.value);
        }
      }
    });

    // File input & Drag-and-Drop for `.qwskin.zip` / `.json`
    if (refs.packFileInput) {
      refs.packFileInput.addEventListener('change', e => {
        const file = e.target && e.target.files && e.target.files[0];
        if (file) {
          handleInspectInput(file, file.name || '');
        }
      });
    }

    if (refs.packDropzone) {
      refs.packDropzone.addEventListener('dragover', e => {
        e.preventDefault();
        e.stopPropagation();
        refs.packDropzone.classList.add('is-dragover');
      });
      refs.packDropzone.addEventListener('dragleave', e => {
        if (!refs.packDropzone.contains(e.relatedTarget)) {
          refs.packDropzone.classList.remove('is-dragover');
        }
      });
      refs.packDropzone.addEventListener('drop', e => {
        e.preventDefault();
        e.stopPropagation();
        refs.packDropzone.classList.remove('is-dragover');
        const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (file) {
          handleInspectInput(file, file.name || '');
        }
      });
    }

    if (refs.importBackdrop) {
      refs.importBackdrop.addEventListener('mousedown', e => {
        if (e.target === refs.importBackdrop) {
          closeImportModal();
        }
      });
    }

    window.addEventListener('keydown', handleWindowKeyDown, true);
  }

  function handleSliderEvent(el, ctrl, immediate) {
    const raw = Number(el.value);
    if (!Number.isFinite(raw)) return;
    updateRangeFill(el);

    const active = getActiveSkin(runtime.getCatalog() || [], runtime.getSettings() || {});
    if (!active || isNativeSkin(active)) return;

    let storeVal = raw;
    let display = String(raw);

    if (ctrl === 'wpOpacity' || ctrl === 'surfaceOpacity' || ctrl === 'scrimOpacity' || ctrl === 'mascotOpacity') {
      storeVal = Number((raw / 100).toFixed(2));
      display = `${Math.round(raw)}%`;
    } else if (ctrl === 'wpBlur') {
      storeVal = Math.round(raw);
      display = `${Math.round(raw)} px`;
    } else if (ctrl === 'wpPosX') {
      storeVal = Math.round(raw);
      display = `${Math.round(raw)}%`;
    } else {
      return;
    }

    if (refs.readouts[ctrl]) {
      refs.readouts[ctrl].textContent = display;
    }

    if (immediate) {
      commitOverrideNow(active.id, ctrl, storeVal);
    } else {
      scheduleOverride(active.id, ctrl, storeVal);
    }
  }

  function ensureDomMounted() {
    if (hostEl && hostEl.isConnected && shadowRoot) return;

    const existing = document.getElementById(HOST_ID);
    if (existing) {
      existing.remove();
    }

    hostEl = document.createElement('div');
    hostEl.id = HOST_ID;
    hostEl.setAttribute('data-open', 'false');
    shadowRoot = hostEl.attachShadow({ mode: 'open' });

    const styleEl = document.createElement('style');
    styleEl.textContent = PANEL_CSS;
    shadowRoot.appendChild(styleEl);

    const wrapper = document.createElement('div');
    wrapper.innerHTML = buildTemplate();
    while (wrapper.firstChild) {
      shadowRoot.appendChild(wrapper.firstChild);
    }

    (document.documentElement || document.body).appendChild(hostEl);

    // Cache DOM refs for zero-jank surgical updates
    refs.overlay = shadowRoot.querySelector('[data-role="overlay"]');
    refs.dialog = shadowRoot.querySelector('.qw-dialog');
    refs.content = shadowRoot.querySelector('[data-role="content"]');
    refs.masterWrap = shadowRoot.querySelector('[data-role="master-wrap"]');
    refs.masterLabel = shadowRoot.querySelector('[data-role="master-label"]');
    refs.disabledBanner = shadowRoot.querySelector('[data-role="disabled-banner"]');
    refs.skinCount = shadowRoot.querySelector('[data-role="skin-count"]');
    refs.sideActiveName = shadowRoot.querySelector('[data-role="side-active-name"]');
    refs.skinGrid = shadowRoot.querySelector('[data-role="skin-grid"]');
    refs.customSkinGrid = shadowRoot.querySelector('[data-role="custom-skin-grid"]');
    refs.customEmpty = shadowRoot.querySelector('[data-role="custom-empty"]');
    refs.packFileInput = shadowRoot.querySelector('[data-role="pack-file-input"]');
    refs.packDropzone = shadowRoot.querySelector('[data-role="pack-dropzone"]');
    refs.pasteBox = shadowRoot.querySelector('[data-role="paste-box"]');
    refs.pasteTextarea = shadowRoot.querySelector('[data-role="paste-textarea"]');
    refs.importBackdrop = shadowRoot.querySelector('[data-role="import-backdrop"]');
    refs.importPreviewCard = shadowRoot.querySelector('[data-role="import-preview-card"]');
    refs.importWarnList = shadowRoot.querySelector('[data-role="import-warn-list"]');
    refs.importNameInput = shadowRoot.querySelector('[data-role="import-name-input"]');
    refs.introKicker = shadowRoot.querySelector('[data-role="intro-kicker"]');
    refs.introTitle = shadowRoot.querySelector('[data-role="intro-title"]');
    refs.introLine = shadowRoot.querySelector('[data-role="intro-line"]');
    refs.introFreqRow = shadowRoot.querySelector('[data-role="intro-freq-row"]');
    refs.tuningNotice = shadowRoot.querySelector('[data-role="tuning-native-notice"]');
    refs.tuningWrap = shadowRoot.querySelector('[data-role="tuning-wrap"]');
    refs.tuningSkinLabel = shadowRoot.querySelector('[data-role="tuning-skin-label"]');
    refs.accentSwatches = shadowRoot.querySelector('[data-role="accent-swatches"]');
    refs.mascotOpacityRow = shadowRoot.querySelector('[data-role="mascot-opacity-row"]');
    refs.toast = shadowRoot.querySelector('[data-role="toast"]');

    refs.checks = {
      enabled: shadowRoot.querySelector('input[data-control="enabled"]'),
      introEnabled: shadowRoot.querySelector('input[data-control="introEnabled"]'),
      clickEffects: shadowRoot.querySelector('input[data-control="clickEffects"]'),
      particlesEnabled: shadowRoot.querySelector('input[data-control="particlesEnabled"]'),
      parallaxEnabled: shadowRoot.querySelector('input[data-control="parallaxEnabled"]'),
      showEntryButton: shadowRoot.querySelector('input[data-control="showEntryButton"]')
    };

    refs.segs = {
      introFrequency: shadowRoot.querySelector('.qw-seg[data-control="introFrequency"]'),
      radiusStyle: shadowRoot.querySelector('.qw-seg[data-control="radiusStyle"]'),
      mascotMode: shadowRoot.querySelector('.qw-seg[data-control="mascotMode"]')
    };

    refs.sliders = {
      wpOpacity: shadowRoot.querySelector('input[data-control="wpOpacity"]'),
      wpBlur: shadowRoot.querySelector('input[data-control="wpBlur"]'),
      surfaceOpacity: shadowRoot.querySelector('input[data-control="surfaceOpacity"]'),
      scrimOpacity: shadowRoot.querySelector('input[data-control="scrimOpacity"]'),
      wpPosX: shadowRoot.querySelector('input[data-control="wpPosX"]'),
      mascotOpacity: shadowRoot.querySelector('input[data-control="mascotOpacity"]')
    };

    refs.readouts = {
      wpOpacity: shadowRoot.querySelector('[data-readout="wpOpacity"]'),
      wpBlur: shadowRoot.querySelector('[data-readout="wpBlur"]'),
      surfaceOpacity: shadowRoot.querySelector('[data-readout="surfaceOpacity"]'),
      scrimOpacity: shadowRoot.querySelector('[data-readout="scrimOpacity"]'),
      wpPosX: shadowRoot.querySelector('[data-readout="wpPosX"]'),
      mascotOpacity: shadowRoot.querySelector('[data-readout="mascotOpacity"]')
    };

    bindEvents();
  }

  function sync() {
    if (!runtime) return;
    ensureDomMounted();

    const catalog = (typeof runtime.getCatalog === 'function' ? runtime.getCatalog() : []) || [];
    const settings = (typeof runtime.getSettings === 'function' ? runtime.getSettings() : {}) || {};
    const enabled = settings.enabled !== false;
    const activeSkin = getActiveSkin(catalog, settings);
    const activeIsNative = isNativeSkin(activeSkin);
    const effectiveSkin = activeSkin && !activeIsNative ? activeSkin : getFirstThemedSkin(catalog) || activeSkin;
    const tuning =
      effectiveSkin && typeof runtime.getEffectiveTuning === 'function'
        ? runtime.getEffectiveTuning(effectiveSkin) || {}
        : (effectiveSkin && effectiveSkin.defaults) || {};

    // Header master switch
    if (refs.checks.enabled) refs.checks.enabled.checked = enabled;
    if (refs.masterWrap) refs.masterWrap.classList.toggle('is-on', enabled);
    if (refs.masterLabel) refs.masterLabel.textContent = enabled ? '皮肤已开启' : '已回退原版';
    if (refs.disabledBanner) refs.disabledBanner.classList.toggle('is-visible', !enabled);

    // Sidebar summary
    if (refs.skinCount) refs.skinCount.textContent = String(catalog.length);
    if (refs.sideActiveName) {
      refs.sideActiveName.textContent = !enabled
        ? '原版千问（已关闭）'
        : activeSkin
          ? activeSkin.name || activeSkin.id
          : '未选择';
    }

    // Tab 1: Skin Catalog Grid (rebuild only when catalog or delete confirm state changes)
    const sig = catalog.map(s => `${s && s.id}:${s && s.name}:${s && s.badge}:${s && s.isCustom ? 1 : 0}`).join('|') + `#del=${pendingDeleteId}`;
    if (sig !== lastCatalogSig) {
      lastCatalogSig = sig;
      renderSkinCatalog(catalog);
    }

    // Highlight active skin card in-place (across both built-in & custom grids)
    const grids = [refs.skinGrid, refs.customSkinGrid].filter(Boolean);
    for (let g = 0; g < grids.length; g++) {
      const cards = grids[g].querySelectorAll('.qw-skin-card[data-skin-id]');
      for (let i = 0; i < cards.length; i++) {
        const card = cards[i];
        const cardId = card.getAttribute('data-skin-id');
        const isCardNative = card.classList.contains('is-native');
        const selected = enabled
          ? activeSkin && cardId === activeSkin.id
          : isCardNative;
        card.classList.toggle('is-active', !!selected);
        card.setAttribute('aria-pressed', selected ? 'true' : 'false');
      }
    }

    // Tab 2: Intro & Motion
    const introSource = activeSkin && !activeIsNative && activeSkin.intro
      ? activeSkin
      : getFirstThemedSkin(catalog);
    if (introSource && introSource.intro) {
      if (refs.introKicker) refs.introKicker.textContent = introSource.intro.kicker || 'LADY QWEN · CINEMATIC INTRO';
      if (refs.introTitle) refs.introTitle.textContent = introSource.intro.title || introSource.name || '主题全屏开场';
      if (refs.introLine) refs.introLine.textContent = introSource.intro.line || '点击或按 Esc 可随时跳过';
    }

    const introOn = settings.introEnabled !== false;
    if (refs.checks.introEnabled) refs.checks.introEnabled.checked = introOn;
    if (refs.introFreqRow) refs.introFreqRow.classList.toggle('is-dim', !introOn);
    setSegmentedActive(refs.segs.introFrequency, settings.introFrequency || 'session');

    if (refs.checks.clickEffects) refs.checks.clickEffects.checked = settings.clickEffects !== false;
    if (refs.checks.particlesEnabled) refs.checks.particlesEnabled.checked = settings.particlesEnabled !== false;
    if (refs.checks.parallaxEnabled) refs.checks.parallaxEnabled.checked = settings.parallaxEnabled !== false;

    // Tab 3: Visual Tuning
    const lockTuning = activeIsNative || !enabled;
    if (refs.tuningNotice) refs.tuningNotice.classList.toggle('is-visible', activeIsNative);
    if (refs.tuningWrap) refs.tuningWrap.classList.toggle('is-locked', lockTuning);
    if (refs.tuningSkinLabel && effectiveSkin) {
      refs.tuningSkinLabel.textContent = `正在精调：${effectiveSkin.name || effectiveSkin.id}`;
    }

    const wpOpacityPct = clamp(toPercent(tuning.wpOpacity, 86), 10, 100);
    const wpBlurPx = clamp(Math.round(Number(tuning.wpBlur != null ? tuning.wpBlur : 0)), 0, 14);
    const surfacePct = clamp(toPercent(tuning.surfaceOpacity, 80), 45, 98);
    const scrimPct = clamp(toPercent(tuning.scrimOpacity, 72), 0, 100);
    const wpPosXPct = clamp(Math.round(Number(tuning.wpPosX != null ? tuning.wpPosX : 82)), 35, 100);
    const mascotPct = clamp(toPercent(tuning.mascotOpacity, 90), 20, 100);

    setSliderValue('wpOpacity', wpOpacityPct, `${wpOpacityPct}%`);
    setSliderValue('wpBlur', wpBlurPx, `${wpBlurPx} px`);
    setSliderValue('surfaceOpacity', surfacePct, `${surfacePct}%`);
    setSliderValue('scrimOpacity', scrimPct, `${scrimPct}%`);
    setSliderValue('wpPosX', wpPosXPct, `${wpPosXPct}%`);
    setSliderValue('mascotOpacity', mascotPct, `${mascotPct}%`);

    const accent = getEffectiveAccent(effectiveSkin, tuning);
    renderAccentSwatches(effectiveSkin, accent);

    setSegmentedActive(refs.segs.radiusStyle, tuning.radiusStyle || 'soft');

    const mascotMode = tuning.mascotMode || 'none';
    setSegmentedActive(refs.segs.mascotMode, mascotMode);
    if (refs.mascotOpacityRow) {
      refs.mascotOpacityRow.classList.toggle('is-dim', mascotMode === 'none');
    }

    updateContrastReadout(effectiveSkin, tuning);

    // Tab 4: Safety
    if (refs.checks.showEntryButton) {
      refs.checks.showEntryButton.checked = settings.showEntryButton !== false;
    }
  }

  function open() {
    if (!runtime && globalThis.__QWEN_SKIN_RUNTIME__) {
      mount(globalThis.__QWEN_SKIN_RUNTIME__);
    }
    ensureDomMounted();
    sync();
    if (isOpen) return;

    prevFocusedEl = document.activeElement;
    isOpen = true;
    hostEl.setAttribute('data-open', 'true');
    refs.overlay.classList.add('is-open');
    refs.overlay.setAttribute('aria-hidden', 'false');

    // Focus close or active tab for smooth keyboard ergonomics
    requestAnimationFrame(() => {
      if (isOpen && shadowRoot) {
        const activeBtn = shadowRoot.querySelector('.qw-tab-btn.is-active');
        if (activeBtn && typeof activeBtn.focus === 'function') {
          activeBtn.focus({ preventScroll: true });
        }
      }
    });
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    closeImportModal();
    if (hostEl) hostEl.setAttribute('data-open', 'false');
    if (refs.overlay) {
      refs.overlay.classList.remove('is-open');
      refs.overlay.setAttribute('aria-hidden', 'true');
    }
    if (prevFocusedEl && typeof prevFocusedEl.focus === 'function' && prevFocusedEl.isConnected) {
      try {
        prevFocusedEl.focus({ preventScroll: true });
      } catch (_) {}
    }
    prevFocusedEl = null;
  }

  function toggle() {
    if (isOpen) {
      close();
    } else {
      open();
    }
  }

  function mount(rt) {
    runtime = rt || globalThis.__QWEN_SKIN_RUNTIME__ || null;
    if (typeof unsubscribe === 'function') {
      try {
        unsubscribe();
      } catch (_) {}
      unsubscribe = null;
    }
    ensureDomMounted();
    if (runtime && typeof runtime.subscribe === 'function') {
      unsubscribe = runtime.subscribe(() => {
        sync();
      });
    }
    sync();
    return api;
  }

  const api = {
    mount,
    open,
    close,
    toggle,
    sync
  };

  globalThis.__QWEN_SKIN_SETTINGS_PANEL__ = api;
})();
