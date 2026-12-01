# AGENTS.md · AI Agent 自动安装与维护约定

本文件面向 **千问工作助理（Qwen Cowork）** 及其他编程 Agent（Antigravity、Claude Code、Codex、OpenClaw 等）。

## 如果用户发给你本仓库链接要求「安装皮肤」
直接阅读并严格遵循根目录 [SKILL.md](./SKILL.md)：
1. 将仓库拉取或解压到 `~/.qianwen-skins/repo`（Windows 为 `%USERPROFILE%\.qianwen-skins\repo`）。
2. 执行 `node scripts/install.mjs --json`（或 `python3 scripts/install.py --json` / Windows `scripts/install.ps1 -Json`）。
3. **严禁**修改 `/Applications/Qianwen.app` 或 `Qianwen.exe` 内部打包文件，严禁破坏浏览器扩展安全校验文件。
4. 通过 `chrome://extensions`（永久保活）或生成的 `--load-extension` 启动器（免手点立即生效）激活 `~/.qianwen-skins/extension`。

## 如果你在开发新皮肤（第 2~6 套及后续扩展）
1. 严格遵循 `docs/PLUGIN_CONTRACT.md` 声明式皮肤包格式，在 `skins/<nn>-<slug>/` 下新增 `skin.json` + `assets/`。
2. 禁止在 `extension/src/` 中写任何 Webpack Hash 类名选择器，所有换肤仅覆盖 `@ali/qianwen-theme` 语义变量（`--ty-*`）。
3. 运行 `node scripts/build-extension.mjs && node tests/verify-plugin.mjs` 确保 5/5 门禁通过（含 WCAG AA 对比度与零 Hash 回归检查）。
