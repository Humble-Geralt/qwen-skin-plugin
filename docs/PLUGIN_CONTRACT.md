# 千问皮肤插件（qwen-skin-plugin）模块契约与目录规范

> 本文档锁定多 Agent 并行开发的共享契约，保证零文件冲突、零接口错位、后续扩展第 2~6 套皮肤无需修改引擎。

## 1. 目录边界与文件所有权

- **Agent A（核心运行时）**：
  - `extension/manifest.json`
  - `extension/background.js`
  - `extension/src/storage.js`
  - `extension/src/tokenEngine.js`
  - `extension/src/backdropLayer.js`
  - `extension/src/content.js`
  - `extension/popup/popup.html`, `extension/popup/popup.css`, `extension/popup/popup.js`
- **Agent B（设置控制中心 + 原生入口自愈挂载）**：
  - `extension/src/settingsPanel.js`
  - `extension/src/settingsHook.js`
- **Agent C（Skin 01 皮肤包 + 构建脚本 + 安装脚本 + 质检测试 + 文档）**：
  - `skins/01-porcelain-starlight/skin.json` & `skins/01-porcelain-starlight/assets/*`
  - `scripts/build-extension.mjs`
  - `scripts/install.sh`
  - `tests/verify-plugin.mjs`
  - `.gitignore`, `README.md`
- **共享引擎产出（构建脚本自动同步，来源于 Claude Opus 5.5 重构的 `preview/`）**：
  - `extension/src/engines/introEngine.js`
  - `extension/src/engines/ambientEngine.js`
  - `extension/skins/index.json` & `extension/skins/<id>/*`
  - `extension/icons/icon-16.png`, `icon-48.png`, `icon-128.png`

---

## 2. 声明式皮肤包格式（`skins/<id>/skin.json`）

```json
{
  "schemaVersion": 1,
  "id": "porcelain-starlight",
  "order": 1,
  "name": "青花星穹",
  "subtitle": "蓝金国风 · 暗色旗舰",
  "badge": "首套主打",
  "baseGround": "dark",
  "description": "深靛青花星穹 × 鎏金折扇微光，左侧星夜柔和承托文字，千问大小姐优雅执扇陪伴右侧。",
  "assets": {
    "wallpaper": "assets/wallpaper.jpg",
    "introPortrait": "assets/intro-portrait.png",
    "mascotChibi": "assets/mascot-chibi.png",
    "mascotFullbody": "assets/mascot-fullbody.png"
  },
  "intro": {
    "style": "porcelain-starlight",
    "kicker": "LADY QWEN · PORCELAIN STARLIGHT",
    "title": "青花星穹 · 执扇启卷",
    "line": "「千问大小姐已就位，今天想一起完成什么大作呢？」",
    "focus": { "x": 0.686, "y": 0.272 },
    "anchor": { "x": 0.55, "y": 0.42 }
  },
  "defaults": {
    "wpOpacity": 0.86,
    "wpBlur": 0,
    "surfaceOpacity": 0.80,
    "scrimOpacity": 0.72,
    "wpPosX": 82,
    "radiusStyle": "soft",
    "mascotMode": "none",
    "mascotOpacity": 0.90,
    "particles": true,
    "clickEffects": true,
    "parallax": true
  },
  "particleTheme": {
    "type": "stardust",
    "colors": ["#e5b969", "#8eb4ff", "#ffffff"],
    "count": 32
  },
  "tokens": {
    "--ty-theme-primary": "#e5b969",
    "--ty-color-primary": "#e5b969",
    "--ty-text-theme": "#e5b969",
    "--ty-background-base": "#0e1224",
    "--ty-color-bg-base": "#0e1224",
    "--ty-background-primary": "#0e1224",
    "--ty-background-pc-sidebar": "#090c1a",
    "--ty-background-card": "#161e3d",
    "--ty-background-answer-card": "#161e3d",
    "--ty-background-input": "#141c3a",
    "--ty-background-pop": "#151d3a",
    "--ty-background-capsule": "#1a2346",
    "--ty-background-setting": "#11162c",
    "--ty-background-user-query": "#222d5a",
    "--ty-background-button": "#e5b969",
    "--ty-background-button-hover": "#f0ca7f",
    "--ty-background-black-button": "#e5b969",
    "--ty-text-primary": "#f4f6ff",
    "--ty-text-line-base": "#f4f6ff",
    "--ty-color-text-line": "#f4f6ff",
    "--ty-text-secondary": "#c4cee8",
    "--ty-text-caption": "#94a2c7",
    "--ty-text-on-inverse": "#101426",
    "--ty-line-border": "rgba(229, 185, 105, 0.24)",
    "--ty-line-heavier": "rgba(229, 185, 105, 0.44)",
    "--ty-line-theme": "rgba(229, 185, 105, 0.72)",
    "--ty-background-option-on": "rgba(229, 185, 105, 0.16)",
    "--ty-background-tag": "rgba(229, 185, 105, 0.16)",
    "--ty-background-hover": "rgba(123, 163, 255, 0.12)"
  },
  "accentPresets": ["#e5b969", "#7ba3ff", "#9c8cff", "#5cd6d0", "#f4a27e"],
  "mascotLines": [
    "星穹已点亮，需要大小姐帮你写代码吗？",
    "放心交给我吧，千问帮我，事半功倍～",
    "按 ⌘⇧K 可以随时打开皮肤与开场动画设置哦 ✨"
  ]
}
```

### `intro` 字段（开场 v2 ·「终帧即壁纸」）

| 字段 | 说明 |
|---|---|
| `style` | 开场签名手法（线稿与标题颜色由 style 固定）：`veil`（淡紫 + 暖金，暗场光缝 + 蓄力四连闪，默认主题）/ `breeze`（靛蓝，风吹水彩）/ `porcelain`（星座勾线 · 青花釉）/ `milktea`（拉花 · 奶茶旋涡 · 珍珠）/ `neon`（全息扫描 · 切片故障 · 准星）/ `sakura`（落樱风显色）/ `ink`（飞白 · 墨晕 · 朱印）/ `amber`（灯芯点燃 · 暖光圈）；也接受完整皮肤 ID 别名 |
| `kicker` / `title` / `line` / `subtitle` | 落款文案；`title` 中 `·` 之后的部分作为副标题（`subtitle` 可单独覆盖） |
| `focus` | 可选，表演画面原图中大小姐**眼睛**的位置（0~1 归一化），勾线从这里出发、镜头从这里拉远 |
| `anchor` | 可选，显影爆发点（折扇 / 奶茶杯 / 台灯，0~1 归一化） |
| `bridge` | 有 `assets.introImage` 时生效：`curtain`（默认，帘幕扫过转场到壁纸）/ `none` |
| `titleAlign` | `right` 时标题放右侧 |
| `wallpaperFocus` | 有 `introImage` 时，壁纸原图中眼睛的位置（此时 `focus` / `anchor` / `crops` 都按开场画面取坐标） |
| `crops` | 正好 4 个 `{x,y,z}`（z 为 1.4~4 倍），`veil` 蓄力四连闪的特写位置，由远到近 |

没有 `assets.introImage` 时，开场直接演出 `assets.wallpaper`，并按壁纸层相同的 `inset: -4%`、`object-position: wpPosX% 38%`、`wpOpacity` 取景，因此最后一帧与壁纸逐像素对齐；有 `introImage` 时先在开场画面上演出，再按 `bridge` 转场到壁纸。`introPortrait` 仅在皮肤没有壁纸时作为旧版兜底。

构建后，`extension/skins/index.json` 的结构为：
```json
{
  "version": 1,
  "defaultSkinId": "velvet-veil",
  "skins": [
    { ...full skin manifest with asset paths prefixed by "skins/01-porcelain-starlight/"... }
  ]
}
```

---

## 3. 持久化设置契约（`chrome.storage.local` 键名：`qwSkinSettings`）

```js
const DEFAULT_SETTINGS = {
  enabled: true,                  // 皮肤总开关（关闭即一键回退原版千问）
  activeSkinId: 'porcelain-starlight', // 或 'native'
  introEnabled: true,             // 打开千问时播放全屏开场动画
  introFrequency: 'session',      // 'session'（每次启动千问播放一次）| 'daily'（每日首次）| 'always'（每次刷新）
  clickEffects: true,             // 点击鼠标粒子/光波反馈动效（可独立开关！）
  particlesEnabled: true,         // 环境悬浮粒子与光标拖尾（可独立开关！）
  parallaxEnabled: true,          // 2.5D 背景视差与轻呼吸（可独立开关！）
  showEntryButton: true,          // 是否在千问界面内显示换肤设置入口按钮
  perSkinOverrides: {}            // { [skinId]: { wpOpacity, wpBlur, surfaceOpacity, scrimOpacity, wpPosX, radiusStyle, mascotMode, mascotOpacity, accent } }
};
```

---

## 4. Content Script 内部运行时接口（`globalThis.__QWEN_SKIN_RUNTIME__`）

由 `extension/src/content.js` 初始化并挂载到 `globalThis.__QWEN_SKIN_RUNTIME__`，供 `settingsPanel.js` 与 `settingsHook.js` 调用：

- `getCatalog()` -> `Array<SkinManifest>`（包含所有已打包皮肤 + 虚拟 `native` 原版千问条目）
- `getSettings()` -> `Settings`
- `getEffectiveTuning(skin)` -> 合并 `skin.defaults` 与 `perSkinOverrides[skin.id]`
- `updateSettings(partial)` -> `Promise<Settings>`（持久化并实时生效）
- `setSkinOverride(skinId, key, value)` -> `Promise<Settings>`
- `resetSkinOverrides(skinId)` -> `Promise<Settings>`
- `playIntro(skinId?)` -> `void`（立即在全屏 100vw × 100vh 播放该皮肤的「终帧即壁纸」五拍开场：勾线 → 显影 → 点睛 → 主界面分层浮现）
- `openSettings()` / `closeSettings()` / `toggleSettings()` -> `void`
- `emergencyDisable()` -> `Promise<void>`（`⌘⇧0` 一键关闭皮肤回退原版，防极端改版卡死）
- `subscribe(listener)` -> `() => void`
- `computeContrast(skin, tuning)` -> `{ primary: number, secondary: number, button: number }`
- `exportSkinJson(skinId)` -> `string`
- `resolveAssetUrl(path)` -> `string`（安全封装 `chrome.runtime.getURL`，非扩展预览环境自动降级为相对路径）

---

## 5. 抗升级铁律（所有模块必须遵守）

1. **禁止依赖 Webpack Hash 类名**（如 `.panel-_BNGIL`、`.sidebar-Ab3xZ` 等）。
2. **样式覆盖只依赖 `@ali/qianwen-theme` 语义变量（`--ty-*`）与标准 HTML/ARIA/语义属性**（`html.qwen-root`, `[data-theme]`, `textarea`, `[role="textbox"]`, `aside`, `nav`）。
3. **所有插件自绘 UI（全屏开场层、设置中心弹窗、右下角立绘挂件）全部使用 Shadow DOM 隔离**，不污染千问 DOM，也不受千问样式变更影响。
4. **所有挂载点（用户区按钮、弹出菜单注入）具备 MutationObserver 节流监听 + 重复挂载幂等保护 + 找不到挂载点时优雅降级为 `⌘⇧K` 与可拖拽极简悬浮徽章**。
5. **扩展内 Canvas 采样图片必须设置 `img.crossOrigin = 'anonymous'` 且所有图片列在 `manifest.json` 的 `web_accessible_resources` 中**，确保在 `https://www.qianwen.com` 上 `getImageData()` 永不跨域报错。
