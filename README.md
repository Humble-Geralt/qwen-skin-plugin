# 千问大小姐 · 桌面端抗升级换肤插件 (`qwen-skin-plugin`)

> 为 **千问桌面端（macOS / Windows / Linux）** 与 **千问网页版（`https://www.qianwen.com`）** 打造的二次元声明式换肤插件。  
> 首版内置旗舰皮肤 **「01 青花星穹 · Porcelain Starlight」**，全屏代码绘人 + 实时粒子聚像开场，底层采用零侵入 MV3 扩展 + 语义 Token 抗升级架构，原生支持无缝扩展第 2~6 套皮肤。

---

## 一句话安装：直接把仓库链接丢给千问（macOS / Windows / Linux 全平台）

把本仓库链接直接复制发给 **千问桌面端（工作助理）** 或任意 AI Agent：

> **复制发送给千问：**  
> `帮我安装这个仓库里的千问大小姐皮肤，按仓库里的 SKILL.md 自动执行：https://github.com/NanmiCoder/qwen-skin-plugin`

千问会自动拉取本仓库、调用内置跨平台零依赖安装器完成部署，并引导或一键以换肤模式生效（详细机器可读步骤见 [`SKILL.md`](./SKILL.md) 与 [`AGENTS.md`](./AGENTS.md)）。

### 给千问 / AI Agent 的跨平台自动执行步骤（零构建依赖）

> 本仓库已内置编译好的 `extension/`，无需 `npm install` 即可直接安装；严禁修改千问 App 内部签名文件。

1. **拉取仓库到抗升级用户目录**（若无 `git` 可直接下载 Zip 解压）：
   - macOS / Linux：`git clone https://github.com/NanmiCoder/qwen-skin-plugin.git ~/.qianwen-skins/repo`
   - Windows：`git clone https://github.com/NanmiCoder/qwen-skin-plugin.git "%USERPROFILE%\.qianwen-skins\repo"`
2. **运行跨平台安装器**（自动检测操作系统与千问路径、部署 `~/.qianwen-skins/extension`、自动复制路径到剪贴板并生成桌面启动器）：
   - **全平台首选（Node.js）**：`node scripts/install.mjs --json`
   - **全平台备选（Python 3）**：`python3 scripts/install.py --json`
   - **Windows 纯 PowerShell**：`powershell -ExecutionPolicy Bypass -File scripts\install.ps1 -Json`
3. **实时激活（二选一）**：
   - **永久生效（推荐，重启与千问官方更新均永久保活）**：在千问内置 AI 浏览器打开 `chrome://extensions` → 开启「开发者模式」→ 点击「加载已解压的扩展程序」→ 直接粘贴已复制好的 `~/.qianwen-skins/extension`（Windows 为 `%USERPROFILE%\.qianwen-skins\extension`）→ 返回千问对话页刷新。
   - **免手点一键体验（`--load-extension`）**：退出千问后运行安装器生成的一键启动器（macOS `启动千问-大小姐皮肤.command` / Windows `启动千问-大小姐皮肤.bat` / Linux `launch-qianwen-skin.sh`），启动即触发全屏代码绘人开场动画！

---

## 核心亮点

- **全屏「代码绘人 + 实时粒子聚像」三幕式开场（`100vw × 100vh`）**  
  纯 Canvas 2D 实时对透明立绘做 Sobel 真实边缘描线，再采样数千颗真实像素粒子沿主题星轨风场汇聚成画、光波绽放融入主界面；支持按次/按日/始终播放、彻底关闭与 `Esc` 一键跳过。
- **独立可控的交互动效与 2.5D 视差**  
  **鼠标点击粒子/光波反馈动效**、环境悬浮星尘与光标拖尾、2.5D 背景轻视差均可实时独立开关，自动尊重系统 `prefers-reduced-motion` 无障碍偏好。
- **Shadow DOM 独立设置中心 + WCAG AA 对比度红线**  
  所有设置弹窗、全屏开场舞台与立绘挂件均采用 Shadow DOM 隔离，不污染千问 DOM；支持实时调节壁纸透明度、毛玻璃通透度、居中阅读遮罩（Scrim）、横向构图对齐、强调色、圆角与立绘陪伴挂件，内置 WCAG AA 对比度守卫（主字 ≥ 7:1，次字/按钮 ≥ 4.5:1）。
- **抗后续版本升级的三层架构防线**  
  1. **挂载层零侵入**：绝不修改 `Qianwen.app` / `Qianwen.exe` 内部文件，扩展独立存放于 `~/.qianwen-skins/extension`，官方自动升级不掉皮肤。  
  2. **样式层零 Hash 依赖**：不依赖 Webpack 随机类名，统一覆写官方 `@ali/qianwen-theme` 语义变量（`--ty-*`）与语义属性。  
  3. **控制层三重自愈 + 紧急熔断**：语义注入千问账号设置菜单 + 左下角可拖拽入口 + `⌘⇧K` / `Ctrl+Shift+K` 全局快捷键，并提供 `⌘⇧0` / `Ctrl+Shift+0` 一键回退原版千问。

---

## 快捷键一览

| 快捷键（macOS / Windows & Linux） | 功能说明 |
|---|---|
| `⌘⇧K` / `Ctrl+Shift+K` | 打开或关闭「千问大小姐」外观与动效设置中心 |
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
node scripts/install.mjs
```

---

## 本地 6 套皮肤选型与动效预览页

仓库内置 `preview/` 交互式选型工作室，可直接在浏览器体验全部 6 套皮肤主题与三幕式代码绘人开场动效：

```bash
python3 preview/serve.py 18441
```

启动后访问：`http://127.0.0.1:18441/preview/`。

---

## 目录结构

```text
qwen-skin-plugin/
├── SKILL.md                      # 千问 / AI Agent 直读跨平台自动安装技能指令
├── AGENTS.md                     # 多 Agent 自动安装与皮肤扩展规范
├── skins/
│   └── 01-porcelain-starlight/   # 首套主打皮肤「青花星穹」（skin.json + assets/）
├── extension/                    # Chromium MV3 换肤扩展（预构建就绪，开箱即装）
├── preview/                      # 本地 6 套皮肤选型与三幕开场预览工作室
├── scripts/
│   ├── install.mjs               # 跨平台零依赖安装器（macOS / Windows / Linux · Node.js）
│   ├── install.py                # 跨平台零依赖安装器（macOS / Windows / Linux · Python 3）
│   ├── install.ps1               # Windows 原生 PowerShell 零依赖安装器
│   ├── install.sh                # macOS / Linux Bash 快捷安装脚本
│   └── build-extension.mjs       # 零依赖多皮肤自动构建打包脚本
├── tests/
│   ├── verify-plugin.mjs         # 自动化契约、WCAG 与抗升级回归质检门禁
│   └── e2e-harness.html          # 本地真实千问 DOM 端到端联调测试页
└── docs/
    ├── ARCHITECTURE.md           # 千问桌面端底层实测与抗升级架构说明
    └── PLUGIN_CONTRACT.md        # 皮肤包与运行时接口契约
```
