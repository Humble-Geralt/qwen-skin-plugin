<p align="center">
  <img src="./assets/readme/hero-banner.jpg" width="100%" alt="千问大小姐 · 千问桌面端抗升级换肤插件主视觉" />
</p>

<h1 align="center">千问大小姐 · 千问桌面端抗升级换肤插件</h1>

<p align="center">
  专为 <strong>千问桌面端（macOS / Windows / Linux）</strong> 与 <strong>千问网页版（qianwen.com）</strong> 打造的二次元声明式换肤插件。<br/>
  把 GitHub 链接直接丢给千问即可零侵入安装，自带<strong>全屏代码绘人粒子开场</strong>与<strong>独立设置中心</strong>，官方升级永不掉皮。
</p>

<p align="center">
  <img src="https://img.shields.io/badge/平台支持-macOS%20%7C%20Windows%20%7C%20Linux-182144?style=flat-square&labelColor=090D1E" alt="支持平台" />
  <img src="https://img.shields.io/badge/架构-CDP%20零侵入%20%2B%20----ty--*%20语义变量-182144?style=flat-square&labelColor=090D1E&color=D6A54A" alt="抗升级架构" />
  <img src="https://img.shields.io/badge/阅读对比度-WCAG%20AA%20全线通过-182144?style=flat-square&labelColor=090D1E&color=4FA879" alt="WCAG AA 对比度" />
  <img src="https://img.shields.io/badge/主题风格-6%20套内置全开%20%2B%20DIY%20皮肤包导入-182144?style=flat-square&labelColor=090D1E&color=6D8FE8" alt="主题风格数量" />
</p>

<p align="center">
  <a href="#一句话安装丢给千问直接生效">一句话安装</a> ·
  <a href="#一键彻底卸载零残留恢复原版">一键卸载</a> ·
  <a href="#换肤前后对比与全屏代码绘人开场">换肤对比与开场</a> ·
  <a href="#6-套千问大小姐主题风格总览全部内置--开箱即切">6 套内置皮肤</a> ·
  <a href="#diy-打造专属皮肤包复制提示词--一键导入-qwskinzip">DIY 皮肤包导入</a> ·
  <a href="#内置外观与皮肤独立设置中心">设置中心</a> ·
  <a href="#抗升级三层架构">抗升级架构</a>
</p>

---

## 一句话安装：丢给千问直接生效

无需 `npm install`，仓库已预置零依赖跨平台 CDP 桌面注入引擎（[`scripts/cdp-daemon.mjs`](./scripts/cdp-daemon.mjs)）与浏览器 MV3 扩展包（[`extension/`](./extension/)）。直接复制下面这句话发给 **千问桌面端（工作助理）** 或任意编程 Agent：

```text
帮我安装这个仓库里的千问大小姐皮肤，按仓库里的 SKILL.md 自动执行：https://github.com/NanmiCoder/qwen-skin-plugin
```

千问会自动按 [`SKILL.md`](./SKILL.md) 与 [`AGENTS.md`](./AGENTS.md) 完成跨平台部署，绝不触碰千问客户端签名文件。

### 手动 / 命令行全平台安装（支持不同系统与版本）

<table>
  <thead>
    <tr>
      <th width="18%">步骤</th>
      <th width="82%">跨平台命令（macOS / Windows / Linux）</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>1. 拉取仓库并进入目录</strong></td>
      <td>
        <strong>macOS / Linux</strong>：<code>git clone https://github.com/NanmiCoder/qwen-skin-plugin.git ~/.qianwen-skins/repo &amp;&amp; cd ~/.qianwen-skins/repo</code><br/>
        <strong>Windows PowerShell（推荐）</strong>：<code>git clone https://github.com/NanmiCoder/qwen-skin-plugin.git "$HOME\.qianwen-skins\repo"; cd "$HOME\.qianwen-skins\repo"</code><br/>
        <strong>Windows CMD</strong>：<code>git clone https://github.com/NanmiCoder/qwen-skin-plugin.git "%USERPROFILE%\.qianwen-skins\repo" &amp;&amp; cd /d "%USERPROFILE%\.qianwen-skins\repo"</code><br/>
        <em>无 git 用户</em>：直接下载 <a href="https://github.com/NanmiCoder/qwen-skin-plugin/archive/refs/heads/main.zip">GitHub ZIP</a>，解压后进入内层 <code>qwen-skin-plugin-main</code> 目录执行下一步即可。
      </td>
    </tr>
    <tr>
      <td><strong>2. 执行零依赖安装器</strong></td>
      <td>
        <strong>全平台 Node.js（首选）</strong>：<code>node scripts/install.mjs --json</code><br/>
        <strong>macOS / Linux 快捷脚本</strong>：<code>bash scripts/install.sh --json</code>（自动寻找系统或千问内置 Node / Python 3）<br/>
        <strong>Windows PowerShell（免装 Node 也可部署）</strong>：<code>powershell -ExecutionPolicy Bypass -File scripts\install.ps1 -Json</code><br/>
        <strong>Python 3 备选</strong>：macOS/Linux <code>python3 scripts/install.py --json</code> ｜ Windows <code>python scripts\install.py --json</code>
      </td>
    </tr>
    <tr>
      <td><strong>3. 激活与实机自检</strong></td>
      <td>
        <strong>千问桌面端（推荐 · 零手点自动注入并自检，不改动 Qianwen.app / Qianwen.exe）</strong>：<br/>
        • macOS：双击或运行 <code>bash ~/.qianwen-skins/launch-qianwen-skin.command</code><br/>
        • Windows：双击或运行 <code>%USERPROFILE%\.qianwen-skins\launch-qianwen-skin.bat</code>（PowerShell 运行 <code>&amp; "$HOME\.qianwen-skins\launch-qianwen-skin.bat"</code>）<br/>
        • Linux：运行 <code>bash ~/.qianwen-skins/launch-qianwen-skin.sh</code><br/>
        启动器会自动以零侵入 CDP 换肤模式重启千问、注入主界面与独立设置窗并输出实时自检结果（自定义安装路径可通过环境变量 <code>QW_SKIN_QIANWEN_BIN</code> 指定，端口冲突可用 <code>QW_SKIN_CDP_PORT=19223</code> 切换；也可运行安装器输出的 <code>statusCommand</code> 随时核验）。<br/>
        <strong>Chrome / Edge / Arc 千问网页版</strong>：打开 <code>chrome://extensions</code> → 开启「开发者模式」→ 加载已解压的扩展程序 → 选择 <code>~/.qianwen-skins/extension</code>（Windows 为 <code>%USERPROFILE%\.qianwen-skins\extension</code>）→ 访问 <code>https://www.qianwen.com</code> 即可生效。
      </td>
    </tr>
  </tbody>
</table>

### 一键彻底卸载（零残留恢复原版）

因为全程**不修改千问本体文件**，无论你在桌面端还是浏览器网页版，都能随时一键彻底卸载，且**无需重启千问就会实时恢复纯原版界面**：

- **方式 A · 一句话让千问卸载**：直接发给千问 `帮我彻底卸载千问大小姐皮肤，运行 ~/.qianwen-skins/uninstall-qianwen-skin.*`（千问会按 [`SKILL.md`](./SKILL.md) 实时卸除页面皮肤、停掉后台守护并删清 `~/.qianwen-skins/` 目录）。
- **方式 B · 双击或运行一键卸载器**（安装时已自动生成在 `~/.qianwen-skins/`，会自动实时卸除当前打开的千问界面皮肤 + 停止后台守护 + 清理全部本地缓存与文件）：
  - **macOS**：双击或运行 `bash ~/.qianwen-skins/uninstall-qianwen-skin.command`
  - **Windows**：双击或运行 `%USERPROFILE%\.qianwen-skins\uninstall-qianwen-skin.bat`（PowerShell 运行 `& "$HOME\.qianwen-skins\uninstall-qianwen-skin.bat"`）
  - **Linux**：运行 `bash ~/.qianwen-skins/uninstall-qianwen-skin.sh`
- **方式 C · 千问界面内直接操作**：按 `⌘⇧K`（Windows 为 `Ctrl+Shift+K`）→「兼容与安全」→ 点击 **「清空并卸除」**（立即清空本地 DIY 皮肤缓存并把当前页还原为原版），或点 **「复制卸载命令」**。
- **Chrome / Edge 网页版**：打开 `chrome://extensions`，在「千问皮肤工坊」卡片上点击 **「移除」** 即可 100% 卸载。

---

## 换肤前后对比与全屏代码绘人开场

完整保留千问桌面端原生 **1:1 居中对话布局与全部功能入口**，通过左侧星夜柔雾遮罩（Scrim）保证文字阅读清晰（首套旗舰皮肤实测主字对比度 **15.13:1**，按钮 **9.98:1**，全线通过 WCAG AA 校验），同时让千问大小姐自然融入右侧视觉焦点：

<p align="center">
  <img src="./assets/readme/before-after.jpg" width="100%" alt="千问桌面端换肤前后 1:1 实机对比" />
</p>

打开千问时可触发 **`100vw × 100vh` 全屏三幕式「代码绘人 + 粒子聚像」开场动画**——纯 Canvas 2D 实时对透明立绘做 Sobel 边缘描线，再采样数千颗真实色粒沿主题星轨风场汇聚成画，最后光波绽放无缝融入主界面（支持按次 / 每日首次 / 始终播放、彻底关闭或按 `Esc` 随时跳过）：

<p align="center">
  <img src="./assets/readme/intro-three-acts.jpg" width="100%" alt="全屏三幕式代码绘人加粒子聚像开场动画实拍" />
</p>

---

## 6 套「千问大小姐」主题风格总览（全部内置 · 开箱即切）

项目围绕「千问大小姐」官方立绘打造了 **6 套风格迥异的深浅主题**（4 套暗色 + 2 套浅色），**全部 6 套均已正式打包内置**，在千问内按 `⌘⇧K`（Windows 为 `Ctrl+Shift+K`）即可 0 延迟瞬切，每套均拥有独立壁纸构图、7 级原生组件色差适配（日常 / 对话 / 工作台 / 技能广场 / 独立设置窗口）、专属无黑边三幕开场动画与主题粒子风场：

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./assets/readme/skin-01-porcelain-starlight.jpg" width="100%" alt="01 青花星穹 Porcelain Starlight" />
      <p>
        <strong>01 青花星穹 · Porcelain Starlight</strong> &nbsp;<code>暗色</code> <code>已内置 · 主打旗舰</code><br/>
        深靛夜空 × 鎏金折扇微光，星轨鎏金描线开场与星尘粒子，实测主字对比度 15.13:1。
      </p>
    </td>
    <td width="50%" valign="top">
      <img src="./assets/readme/skin-02-cloud-milktea.jpg" width="100%" alt="02 云间茶会 Cloud Milktea" />
      <p>
        <strong>02 云间茶会 · Cloud Milktea</strong> &nbsp;<code>浅色</code> <code>已内置 · 日间护眼</code><br/>
        「请全国人民喝奶茶」热梗瓷白浅紫主题，Q 版珍珠螺旋聚像开场，对比度 15.88:1 清爽护眼。
      </p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="./assets/readme/skin-03-neon-cyber.jpg" width="100%" alt="03 赛博霓虹 Neon Cyber" />
      <p>
        <strong>03 赛博霓虹 · Neon Cyber</strong> &nbsp;<code>暗色</code> <code>已内置 · 机能极客</code><br/>
        青紫全息折扇 × 机能直角工作台，矩阵光雨激光扫描开场，对比度 16.26:1 极客拉满。
      </p>
    </td>
    <td width="50%" valign="top">
      <img src="./assets/readme/skin-04-sakura-twilight.jpg" width="100%" alt="04 落樱书阁 Sakura Twilight" />
      <p>
        <strong>04 落樱书阁 · Sakura Twilight</strong> &nbsp;<code>暗色</code> <code>已内置 · 浪漫氛围</code><br/>
        暮樱紫霞与木栏庭院电影光感，漫天发光樱瓣风场聚像开场，柔和温暖不刺目。
      </p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="./assets/readme/skin-05-ink-jade.jpg" width="100%" alt="05 墨韵宣纸 Ink Jade" />
      <p>
        <strong>05 墨韵宣纸 · Ink Jade</strong> &nbsp;<code>浅色</code> <code>已内置 · 极简办公</code><br/>
        新中式宣纸留白 × 青墨笔触与朱砂「千问」古印开场，16.03:1 徽墨对比度，长文办公首选。
      </p>
    </td>
    <td width="50%" valign="top">
      <img src="./assets/readme/skin-06-amber-atelier.jpg" width="100%" alt="06 暖金夜读 Amber Atelier" />
      <p>
        <strong>06 暖金夜读 · Amber Atelier</strong> &nbsp;<code>暗色</code> <code>已内置 · 深夜沉浸</code><br/>
        酒红胡桃书房 × 琥珀台灯与黄铜浑天仪微光，萤火光尘开场，越夜越沉浸。
      </p>
    </td>
  </tr>
</table>

> 想在浏览器里单独体验全部 6 套风格？也可运行 `python3 preview/serve.py 18441` 打开 `http://127.0.0.1:18441/preview/`。

---

## DIY 打造专属皮肤包：复制提示词 → 一键导入 `.qwskin.zip`

不想只用内置 6 套？参考 [`CC-haha`](https://github.com/NanmiCoder/claude-code-haha) 的便携皮肤包机制，本插件已内置 **「AI 皮肤包制作提示词」+「零依赖 `.qwskin.zip` / `skin.json` 导入导出」**，普通用户只需两步就能把任意喜欢的二次元角色、动漫场景或极简配色变成自己的千问皮肤：

1. **① 复制制作提示词交给 AI**：在千问内按 `⌘⇧K` →「皮肤方案」→ 点击 **「复制 AI 制作提示词」**，把提示词粘贴给 **千问工作助理 / Claude Code / Codex / Antigravity**（或任何带生图能力的 Agent），在末尾补上一句你的主题想法（如 *"帮我做一套银白机甲猫娘暗色皮肤，带 16:9 壁纸和透明 Q 版立绘"*），AI 就会按契约自动生成壁纸、立绘、配色并打包好 `<slug>.qwskin.zip`。
2. **② 拖入或一键导入并启用**：把生成的 `.qwskin.zip`（或纯配色 `skin.json` / 直接粘贴 AI 输出的 JSON 代码块）拖进设置面板的 **「自定义与外部皮肤包」** 区域，系统会先做 **Dry-Run 预览体检**（实时展示 16:9 真实壁纸预览、WCAG 对比度评分、图片真实魔数安全校验），自由起个名字点 **「确认导入并立即启用」** 即可持久化保存（本地 IndexedDB 存图片，不怕撑爆配额，也支持随时再打包导出 `.qwskin.zip` 分享给朋友！）。

```text
my-custom-skin.qwskin.zip
├── skin.json                    # 必填：仅需 10 个核心 --ty-* 色值，其余 7 套千问变量自动派生
└── assets/                      # 可选：本地图片素材（PNG / JPEG / WebP，单张 <= 6 MB，整包 <= 18 MB）
    ├── wallpaper.jpg            # 推荐 16:9 宽屏，主角靠右 65%~85%，左侧留安静负空间承托文字
    ├── intro-portrait.png       # 可选：纯透明底 RGBA 人物立绘（触发全屏代码描线 + 粒子聚像开场）
    ├── mascot-chibi.png         # 可选：右下角 Q 版陪伴挂件（纯透明底 RGBA 裁边）
    └── mascot-fullbody.png      # 可选：右下角正比立绘挂件（纯透明底 RGBA 裁边）
```

<details>
<summary><strong>点击展开：可直接复制发给 AI 的「千问皮肤包制作提示词」</strong></summary>

```markdown
# 千问皮肤工坊 · 外部 AI / Agent 自定义皮肤包制作规范（.qwskin.zip）

请严格按照以下契约，为我创作并打包一个自包含、跨版本升级不失效的千问桌面端 / 网页版皮肤包（<slug>.qwskin.zip）。
不要编写覆盖 DOM 的任意 CSS 或 JS，也不要使用任何外链图片 URL；导入时会自动校验 WCAG 对比度与图片魔数安全格式。

1. 压缩包目录结构：
   <slug>.qwskin.zip
   ├── skin.json
   └── assets/
       ├── wallpaper.jpg          # 推荐 16:9（如 1376x768 或 1920x1080），主角放右侧 65%~85%，左侧留暗/浅负空间承托文字
       ├── intro-portrait.png     # 可选：纯透明底 RGBA 人物图（触发全屏粒子聚像开场）
       ├── mascot-chibi.png       # 可选：纯透明底 Q 版立绘（512~640px 裁边）
       └── mascot-fullbody.png    # 可选：纯透明底正比立绘（512x900 裁边）

2. skin.json 只需提供核心 10 个 --ty-* 变量（--ty-theme-primary / --ty-text-link / --ty-background-base / --ty-background-pc-sidebar / --ty-background-card / --ty-background-user-query / --ty-text-primary / --ty-text-secondary / --ty-text-caption / --ty-text-on-inverse），加上 baseGround ("dark"|"light")、intro、defaults、particleTheme、accentPresets、mascotLines。
   其余 7 套千问变量（侧栏、模型下拉、工作台、技能广场、代码块、原生独立设置窗）均由插件自动派生。
   红线：主字/卡片对比度 >= 7.0:1，次字/底色 >= 4.5:1，按钮反色 >= 4.5:1；禁止 url( / @import / 分号 / SVG。

3. 打包命令：(cd skin-build && zip -r ../my-qwen-skin.qwskin.zip skin.json assets)
   （若当前环境不能写文件，请直接输出完整 skin.json 代码块以便粘贴导入。）

---
本次我想要的千问皮肤主题 / 角色设定 / 本地参考图：
```

</details>

---

## 内置「外观与皮肤」独立设置中心

所有皮肤控制项、开场舞台与立绘挂件均采用 **Shadow DOM 完全隔离渲染**，既会自动语义注入千问左下角账号设置菜单，也提供可拖拽悬浮入口与全局快捷键，不与千问原生样式冲突：

<p align="center">
  <img src="./assets/readme/settings-showcase.jpg" width="100%" alt="Shadow DOM 独立外观与皮肤设置中心界面实拍" />
</p>

| 控制项 / 快捷键 | 说明 |
|---|---|
| **皮肤方案秒切 & DIY 导入** | 一键瞬切 6 套内置皮肤或回退「原版千问」；内置「复制 AI 制作提示词」、`.qwskin.zip` / `skin.json` 拖拽导入预览、打包导出与删除管理 |
| **全屏开场动画开关与频次** | 支持开启 / 关闭开场，可选「每次启动」「每日首次」「每次刷新」，并支持随时点击全屏试播 |
| **交互动效独立开关** | **鼠标点击粒子/光波反馈动效**、背景悬浮粒子与光标光轨、2.5D 背景轻视差均可逐项独立开关，自动尊重系统 `prefers-reduced-motion` |
| **视觉精调与对比度守卫** | 实时调节壁纸透明度、毛玻璃通透度、居中阅读遮罩（Scrim）、横向构图对齐与强调色，内置 WCAG AA 对比度红线检测 |
| **`⌘⇧K` / `Ctrl+Shift+K`** | 随时呼出或收起「外观与皮肤」设置中心 |
| **`⌘⇧0` / `Ctrl+Shift+0`** | **紧急熔断**：一键停用全部换肤效果，瞬间恢复 100% 原版千问界面 |
| **`Esc`** | 立即跳过正在播放的全屏开场动画 |

---

## 抗升级三层架构

针对千问桌面端持续迭代容易导致传统补丁失效的问题，插件基于实测的千问桌面端 Chromium 内核与 `@ali/qianwen-theme` 语义主题系统构建三层防线：

<p align="center">
  <img src="./assets/readme/architecture-flow.svg" width="100%" alt="千问大小姐换肤插件三层抗升级架构流程图" />
</p>

1. **挂载层零侵入**：不修改 `Qianwen.app` / `Qianwen.exe` 任何内部打包或签名文件；千问桌面端通过标准 Chromium CDP 协议（`cdp-daemon.mjs`）动态挂载，Chrome / Edge 网页版走标准 MV3 扩展，全部资产独立常驻 `~/.qianwen-skins/`，官方自动更新不掉皮。
2. **样式层零 Hash 依赖**：绝不硬编码 Webpack 编译产生的随机类名，统一覆写官方 `@ali/qianwen-theme` 暴露的 `--ty-*` 语义 CSS 变量与语义属性，改版换类名依然稳定生效。
3. **控制层三重自愈 + 紧急熔断**：语义文本挂载原生「设置」侧栏 + 左下角独立入口 + 全局快捷键 `⌘⇧K` 三重保障；并提供 `cdp-daemon.mjs --status` 实时 DOM 注入核验与 `⌘⇧0` 一键回退原版。

> 深入底层原理与皮肤包 Schema 规范，请参阅 [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) 与 [`docs/PLUGIN_CONTRACT.md`](./docs/PLUGIN_CONTRACT.md)。

---

## 后续多皮肤扩展与本地预览

除了直接在设置中心一键导入 `.qwskin.zip` 之外，如果你想向仓库贡献第 7 套及更多内置皮肤，同样**无需改动任何引擎代码**，只需遵循声明式皮肤包规范：

1. 在 `skins/` 下新建目录（例如 `skins/07-your-theme/`），放入 `skin.json`（`schemaVersion: 1`）与 `assets/`（`wallpaper.jpg`、`intro-portrait.png`、`mascot-chibi.png`、`mascot-fullbody.png`）。
2. 确保 `skin.json` 不含 `url(` / `@import` / `javascript:` 等危险关键字，且文字与底色满足 WCAG AA 对比度门禁。
3. 执行构建、自动化质检与本地同步（零第三方构建依赖）：

```bash
node scripts/build-extension.mjs
node tests/verify-plugin.mjs
node scripts/install.mjs
```

<details>
<summary><strong>展开查看项目目录结构</strong></summary>

```text
qwen-skin-plugin/
├── SKILL.md                      # 千问 / AI Agent 直读跨平台自动安装技能指令
├── AGENTS.md                     # 多 Agent 自动安装与多皮肤扩展约定
├── assets/
│   ├── themes/                   # 6 套原创高清二次元壁纸与透明立绘素材
│   └── readme/                   # README 实机截图、主视觉展板与抗升级架构 SVG
├── skins/
│   ├── 01-porcelain-starlight/   # 01 青花星穹（暗色旗舰）
│   ├── 02-cloud-milktea/         # 02 云间茶会（浅色护眼 · 奶茶热梗）
│   ├── 03-neon-cyber/            # 03 赛博霓虹（暗色机能）
│   ├── 04-sakura-twilight/       # 04 落樱书阁（暗色暮霞）
│   ├── 05-ink-jade/              # 05 墨韵宣纸（浅色极简）
│   └── 06-amber-atelier/         # 06 暖金夜读（暗色书房）
├── extension/                    # 预构建就绪的 Chromium MV3 扩展包（含皮肤包编解码与 IndexedDB 存储）
├── preview/                      # 本地 6 套风格交互选型与三幕开场预览工作室
├── scripts/
│   ├── cdp-daemon.mjs            # 零依赖跨平台 CDP 桌面端注入守护与实机自检引擎
│   ├── install.mjs               # 跨平台零依赖安装器（macOS / Windows / Linux · Node.js）
│   ├── install.py                # 跨平台零依赖安装器（macOS / Windows / Linux · Python 3）
│   ├── install.ps1               # Windows 原生 PowerShell 零依赖安装器
│   ├── install.sh                # macOS / Linux Bash 快捷安装脚本
│   └── build-extension.mjs       # 零依赖多皮肤自动构建打包脚本
├── tests/
│   ├── verify-plugin.mjs         # 契约、WCAG AA、零 Hash、CDP 引擎与便携皮肤包质检门禁（7/7）
│   └── e2e-harness.html          # 真实千问 DOM 端到端联调测试页
└── docs/
    ├── ARCHITECTURE.md           # 千问桌面端底层实测与三层抗升级架构文档
    └── PLUGIN_CONTRACT.md        # 声明式皮肤包与运行时接口契约
```

</details>
