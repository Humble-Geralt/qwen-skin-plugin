# AGENTS.md · AI Agent 自动安装与维护约定

本文件面向 **千问工作助理（Qwen Cowork）** 及其他编程 Agent（Antigravity、Claude Code、Codex、OpenClaw 等）。

## 如果用户发给你本仓库链接要求「安装皮肤」
直接阅读并严格遵循根目录 [SKILL.md](./SKILL.md)：
1. 将仓库拉取或解压到 `~/.qianwen-skins/repo`（Windows 为 `%USERPROFILE%\.qianwen-skins\repo`）。
2. 执行 `node scripts/install.mjs --json`（或 `python3 scripts/install.py --json` / Windows `scripts/install.ps1 -Json`）。
3. **严禁**修改 `/Applications/Qianwen.app` 或 `Qianwen.exe` 内部打包与签名文件。
4. **仅针对千问桌面端 App**：使用零侵入 CDP 引擎（`~/.qianwen-skins/cdp-daemon.mjs` 与纯英文一键启动器 `launch-qianwen-skin.command` / `.bat` / `.sh`）注入并调用 `node ~/.qianwen-skins/cdp-daemon.mjs --status --json` 核验真实 DOM 生效；安装器会同时注册自动换肤后台守护（`cdp-daemon.mjs --watch`，macOS LaunchAgent / Windows HKCU Run / Linux XDG autostart），之后用户正常打开千问即自动带皮肤，启动器只需首次运行（已禁用普通浏览器网页版注入）。
5. **更新**：若用户要求更新皮肤（或贴来设置中心复制的更新提示词），按 [SKILL.md](./SKILL.md) 的 Step 4.5 执行：`git pull` 仓库 → 重跑安装器 → 重启千问 → `--status --json` 核验。
6. **一键彻底卸载**：若用户要求卸载皮肤，执行 `~/.qianwen-skins/uninstall-qianwen-skin.{command,bat,sh}`（或 `node scripts/install.mjs --uninstall --purge-repo --json`），会先通过 `cdp-daemon.mjs --teardown --purge-data` 注销自动换肤守护、实时还原正在运行的千问界面并停止后台守护，再清空全部外置文件（无需杀千问进程）。

## 如果你在开发新皮肤（第 7 套及后续扩展）
1. 严格遵循 `docs/PLUGIN_CONTRACT.md` 声明式皮肤包格式，在 `skins/<nn>-<slug>/` 下新增 `skin.json` + `assets/`。
2. 禁止在 `extension/src/` 中写任何 Webpack Hash 类名选择器，所有换肤仅覆盖 `@ali/qianwen-theme` 语义变量（`--ty-*`）。
3. 运行 `node scripts/build-extension.mjs && node tests/verify-plugin.mjs` 确保全部 7/7 质检门禁通过（含 WCAG AA 对比度、零 Hash 回归、CDP 引擎与便携皮肤包安全校验）。
