---
name: qwen-skin-installer
description: 为千问桌面端（macOS / Windows / Linux）或浏览器千问网页版一键安装「千问大小姐」抗升级换肤插件（全屏代码绘人开场动画 + Shadow DOM 设置中心 + 点击动效开关）。当用户把本 GitHub 仓库链接发给千问或任意 AI Agent 要求「安装千问皮肤 / 换上千问大小姐同款皮肤」时触发执行。
---

# 千问 / AI Agent 自动安装指令（跨平台：macOS / Windows / Linux）

当用户把本仓库地址（`https://github.com/NanmiCoder/qwen-skin-plugin`）发给你并说「帮我装上这个千问大小姐皮肤」时，请**严格按以下 3 步全自动执行**，无需改动千问安装包内部任何文件（绝对禁止修改 `/Applications/Qianwen.app` 或 `Qianwen.exe` 签名文件）：

## Step 1：获取仓库代码到本地抗升级目录
- 优先使用 `git` 克隆（如已存在则 `git pull`）：
  - macOS / Linux：`git clone https://github.com/NanmiCoder/qwen-skin-plugin.git ~/.qianwen-skins/repo`
  - Windows：`git clone https://github.com/NanmiCoder/qwen-skin-plugin.git "%USERPROFILE%\.qianwen-skins\repo"`
- 若用户机器未安装 `git`，直接下载仓库 Zip（`https://github.com/NanmiCoder/qwen-skin-plugin/archive/refs/heads/main.zip`）解压至 `~/.qianwen-skins/repo`（本仓库已内置编译好的 `extension/`，无需任何 `npm install` 或构建环境！）。

## Step 2：运行跨平台零依赖安装器
进入 `~/.qianwen-skins/repo` 后，按当前系统任选可用运行时执行（均支持 `--json` 输出结构化结果）：
- **首选（全平台通用 Node.js）**：`node scripts/install.mjs --json`
- **备选（全平台通用 Python 3）**：`python3 scripts/install.py --json`
- **Windows 纯 PowerShell（零依赖）**：`powershell -ExecutionPolicy Bypass -File scripts/install.ps1 -Json`

执行完成后，扩展已安全部署到：
- macOS / Linux：`~/.qianwen-skins/extension`
- Windows：`%USERPROFILE%\.qianwen-skins\extension`
且扩展路径已自动复制到系统剪贴板，并生成对应平台的「一键启动器」。

## Step 3：实时生效（二选一，按用户授权执行）
1. **永久生效（推荐，重启与千问官方升级均永久保活）**：
   - 若你当前具备 `computer-use` / 浏览器操作权限并获用户同意：在千问桌面端内置 AI 浏览器打开 `chrome://extensions` → 打开右上角「开发者模式」→ 点击「加载已解压的扩展程序」→ 选择上述 `extensionPath` → 切回千问对话页刷新。
   - 若无 GUI 操作权限：直接把上述 `extensionPath`（已在剪贴板中）和 3 步加载引导展示给用户，用户 5 秒内粘贴确认即可永久生效。
2. **立即免手点体验（`--load-extension`）**：
   - 若用户希望不手动点设置、立刻重启看到全屏代码绘人开场：直接提示或协助用户退出当前千问进程，并执行安装器 JSON 返回的 `relaunchCommand`（或双击 `launcherPath`）。

## Step 4：向用户回报结果与快捷键
安装完成后，告知用户：
- 打开/关闭皮肤与动效设置中心：**`⌘⇧K`**（Windows / Linux：**`Ctrl+Shift+K`**），也可在左下角悬浮「皮肤」按钮或账号设置菜单进入；
- 独立开关：**全屏开场动画开关**、**点击鼠标动效开关**、**背景粒子/2.5D 视差开关**、壁纸透明度与毛玻璃精调；
- 紧急一键回退原版千问：**`⌘⇧0`**（Windows / Linux：**`Ctrl+Shift+0`**）。
