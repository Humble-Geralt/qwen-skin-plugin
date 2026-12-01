# 千问大小姐 · 桌面端抗升级换肤插件 (`qwen-skin-plugin`)

> 为千问桌面端（`/Applications/Qianwen.app`）与千问网页版（`https://www.qianwen.com`）打造的声明式换肤插件。  
> 首版内置旗舰皮肤 **「01 青花星穹 · Porcelain Starlight」**，底层采用零侵入 MV3 扩展 + 声明式皮肤包架构，原生支持无限扩展后续多套主题。

---

## 核心亮点

- **全屏「代码绘人 + 实时粒子聚像」三幕式开场**  
  纯 Canvas 2D 实时对透明立绘做 Sobel 真实边缘描线，再采样数千颗真实像素粒子沿主题星轨风场汇聚成画、光波绽放融入主界面；支持按次/按日/始终播放与 `Esc` 一键跳过。
- **可独立开关的交互微粒与 2.5D 视差**  
  环境悬浮星尘、光标轨迹、鼠标点击光波反馈、2.5D 背景轻视差均可实时独立开关，自动尊重系统 `prefers-reduced-motion` 无障碍偏好。
- **Shadow DOM 独立设置中心 + WCAG AA 对比度红线**  
  所有自绘设置面板、开场舞台与立绘挂件均采用 Shadow DOM 隔离，不污染千问 DOM；支持实时调节壁纸透明度、毛玻璃面板通透度、左侧阅读遮罩（Scrim）、强调色、圆角与立绘陪伴挂件，内置 WCAG AA 对比度守卫（主字 ≥ 7:1，次字/按钮 ≥ 4.5:1），兼顾颜值与长时间办公可读性。
- **抗后续版本升级的三层架构防线**  
  1. **挂载层零侵入**：绝不修改 `/Applications/Qianwen.app` 内部文件，扩展独立同步至 `~/.qianwen-skins/extension`，保持 macOS 代码签名完整，千问自动升级不丢皮肤。  
  2. **样式层零 Hash 依赖**：不依赖 Webpack 随机类名，统一通过覆写官方 `@ali/qianwen-theme` 语义变量（`--ty-*`）与标准语义属性生效。  
  3. **控制层自愈 + 熔断兜底**：原生入口自愈挂载，同时提供 `⌘⇧K` 全局快捷键与 `⌘⇧0` 一键回退原版千问，极端改版也不卡死。

---

## 快速安装与启用（3 步零侵入）

### 第 1 步：构建并同步到抗升级目录

在仓库根目录执行安装脚本（自动打包所有 `skins/` 皮肤包、同步引擎与图标，并复制到 `~/.qianwen-skins/extension`）：

```bash
./scripts/install.sh
```

> 若只想本地重新打包而不复制到家目录，可执行：`node scripts/build-extension.mjs`。

### 第 2 步：加载扩展到千问桌面端（或浏览器）

- **千问桌面端（推荐）**：  
  1. 打开 `/Applications/Qianwen.app`，进入内置 AI 浏览器，在地址栏输入 `chrome://extensions` 并回车。  
  2. 打开右上角 **「开发者模式」** 开关。  
  3. 点击 **「加载已解压的扩展程序」**，在目录选择框中按 `⌘⇧G`，输入并选择 `~/.qianwen-skins/extension`。
- **千问网页版（Chrome / Edge / Arc）**：  
  同样打开 `chrome://extensions`（Edge 为 `edge://extensions`）→ 开启开发者模式 → 加载已解压的扩展程序 `~/.qianwen-skins/extension` → 打开 `https://www.qianwen.com`。
- **命令行快速调试（可选）**：  
  先完全退出千问桌面端后，可单行启动测试：
  ```bash
  /Applications/Qianwen.app/Contents/MacOS/Qianwen --load-extension="$HOME/.qianwen-skins/extension"
  ```

### 第 3 步：刷新体验

回到千问对话页刷新，即刻触发 **「青花星穹 · 执扇启卷」** 全屏开场动画，进入换肤工作台。

---

## 快捷键一览

| 快捷键（macOS / Windows） | 功能说明 |
|---|---|
| `⌘⇧K` / `Ctrl+Shift+K` | 打开或关闭「千问大小姐」皮肤与动效设置中心 |
| `⌘⇧0` / `Ctrl+Shift+0` | **紧急熔断**：一键关闭皮肤并立即回退原版千问界面 |
| `Esc` | 立即跳过正在播放的全屏开场动画 |

---

## 后续多套皮肤扩展指南（`skins/02~06` 零改引擎）

本插件采用声明式皮肤包契约（详见 [`docs/PLUGIN_CONTRACT.md`](docs/PLUGIN_CONTRACT.md)）。后续新增第 2~6 套（或社区自制）皮肤**无需修改任何引擎代码**，只需 3 步：

1. 在 `skins/` 下新建目录（如 `skins/02-cloud-milktea/`），放入 `skin.json` 与 `assets/`（`wallpaper.jpg`、`intro-portrait.png`、`mascot-chibi.png`、`mascot-fullbody.png`）。
2. 确保 `skin.json` 满足 `schemaVersion: 1`、不含禁用关键字（`url(` / `@import` / `javascript:`），且文字与背景色满足 WCAG AA 对比度红线。
3. 运行构建与质检命令，构建脚本会自动按 `order` 排序打包并刷新 `extension/skins/index.json`：

```bash
node scripts/build-extension.mjs
node tests/verify-plugin.mjs
./scripts/install.sh
```

---

## 启动本地多套皮肤选型预览页

仓库内置 `preview/` 交互式选型工作室，可直接在浏览器体验全部 6 套皮肤主题与三幕式开场动效：

```bash
python3 preview/serve.py 18441
```

启动后在浏览器访问：`http://127.0.0.1:18441/preview/`。

---

## 开发与质量门禁

```bash
# 1. 构建皮肤包、同步动效引擎并生成扩展图标
node scripts/build-extension.mjs

# 2. 运行自动化质检（MV3 清单 / JS 语法 / WCAG AA / 抗升级零 Hash 回归 / 资产完整性）
node tests/verify-plugin.mjs

# 3. 同步至本地持久化安装目录 ~/.qianwen-skins/extension
./scripts/install.sh
```

## 目录结构

```text
qwen-skin-plugin/
├── skins/
│   └── 01-porcelain-starlight/   # 首套主打皮肤「青花星穹」（skin.json + assets/）
├── extension/                    # Chromium MV3 换肤扩展（运行时 + 自动生成的 skins/icons/engines）
├── preview/                      # 本地 6 套皮肤选型与动效预览工作室
├── scripts/
│   ├── build-extension.mjs       # 零依赖皮肤与扩展构建脚本
│   └── install.sh                # macOS 零侵入安装与同步向导
├── tests/
│   └── verify-plugin.mjs         # 自动化契约、WCAG 与抗升级回归质检门禁
└── docs/
    ├── ARCHITECTURE.md           # 千问桌面端结构实测与抗升级架构说明
    └── PLUGIN_CONTRACT.md        # 声明式皮肤包与运行时接口契约
```
