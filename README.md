<p align="center">
  <img src="./assets/readme/hero-banner.jpg" width="100%" alt="千问大小姐 · 千问桌面端抗升级换肤插件主视觉" />
</p>

<h1 align="center">千问大小姐 · 千问桌面端抗升级换肤插件</h1>

<p align="center">
  专为 <strong>千问桌面端（macOS / Windows / Linux）</strong> 与 <strong>千问网页版（qianwen.com）</strong> 打造的二次元声明式换肤插件。<br/>
  一句口令丢给千问即可零侵入安装，自带<strong>「终帧即壁纸」全屏开场</strong>与<strong>独立设置中心</strong>，官方升级永不掉皮。
</p>

https://github.com/user-attachments/assets/da9a4912-3258-450d-ad55-fd3769a01be1

<p align="center"><sub>▲ 开场预览（1080p · 27 秒 · 有配乐，点开声音更好）｜ 仓库内同款文件：<a href="./assets/readme/qianwen-intro-1080p.mp4"><code>assets/readme/qianwen-intro-1080p.mp4</code></a></sub></p>

<p align="center">
  <img src="https://img.shields.io/badge/平台支持-macOS%20%7C%20Windows%20%7C%20Linux-182144?style=flat-square&labelColor=090D1E" alt="支持平台" />
  <img src="https://img.shields.io/badge/架构-CDP%20零侵入%20%2B%20----ty--*%20语义变量-182144?style=flat-square&labelColor=090D1E&color=D6A54A" alt="抗升级架构" />
  <img src="https://img.shields.io/badge/阅读对比度-WCAG%20AA%20全线通过-182144?style=flat-square&labelColor=090D1E&color=4FA879" alt="WCAG AA 对比度" />
  <img src="https://img.shields.io/badge/主题风格-7%20套内置全开%20%2B%20DIY%20皮肤包导入-182144?style=flat-square&labelColor=090D1E&color=6D8FE8" alt="主题风格数量" />
</p>

<p align="center">
  <a href="#一句话安装">一句话安装</a> ·
  <a href="#手动安装按平台展开">手动安装</a> ·
  <a href="#一键彻底卸载">一键卸载</a> ·
  <a href="#换肤对比与全屏开场">实机对比</a> ·
  <a href="#7-套内置主题总览">7 套内置皮肤</a> ·
  <a href="#diy-专属皮肤包">DIY 皮肤包</a> ·
  <a href="#独立外观设置中心">设置中心</a> ·
  <a href="#抗升级三层架构">抗升级架构</a>
</p>

---

## 一句话安装

无需 `npm install`，仓库已预置零依赖跨平台 CDP 桌面注入引擎（[`scripts/cdp-daemon.mjs`](./scripts/cdp-daemon.mjs)）与浏览器 MV3 扩展包（[`extension/`](./extension/)）。直接复制下面这句话发给 **千问桌面端（工作助理）** 或任意编程 Agent：

```text
帮我安装这个仓库里的千问大小姐皮肤，按仓库里的 SKILL.md 自动执行：https://github.com/NanmiCoder/qwen-skin-plugin
```

> [!TIP]
> 千问会自动按 [`SKILL.md`](./SKILL.md) 与 [`AGENTS.md`](./AGENTS.md) 将插件部署到 `~/.qianwen-skins/`，**绝不触碰** `Qianwen.app` / `Qianwen.exe` 内部签名文件，官方自动升级也不掉皮。
>
> **装一次，一直生效**：安装时会注册一个轻量后台守护（macOS LaunchAgent / Windows 登录启动项 / Linux XDG autostart）。之后无论从 Dock、启动台、开始菜单还是开机自启正常打开千问，都会自动带上皮肤，不用每次再点启动器。在皮肤设置里关掉皮肤（或按 `⌘⇧0`），下次打开就保持原版；想恢复，再运行一次启动器。卸载时这个守护会一并移除。

### 手动安装（按平台展开）

<details>
<summary><strong>macOS 手动安装（命令行 / 一键启动器）</strong></summary>

**1. 克隆仓库并执行零依赖安装器**

```bash
git clone https://github.com/NanmiCoder/qwen-skin-plugin.git ~/.qianwen-skins/repo
cd ~/.qianwen-skins/repo

# 首选（Node.js）
node scripts/install.mjs --json

# 备选：自动探测系统或千问内置 Node（无 Node 时回退 Python 3）
# bash scripts/install.sh --json
# python3 scripts/install.py --json
```

**2. 首次立即生效**（也可在 Finder 中直接双击 `~/.qianwen-skins/launch-qianwen-skin.command`；之后正常打开千问就会自动带皮肤）

```bash
bash ~/.qianwen-skins/launch-qianwen-skin.command
```

**3. 实时 DOM 注入自检（可选）**

```bash
node ~/.qianwen-skins/cdp-daemon.mjs --status --json
```

> 如千问安装在非默认路径，可通过 `QW_SKIN_QIANWEN_BIN` 指定可执行文件；端口冲突时可设 `QW_SKIN_CDP_PORT=19223`。

</details>

<details>
<summary><strong>Windows 手动安装（PowerShell 推荐 / CMD）</strong></summary>

> 一键启动器 `launch-qianwen-skin.bat` 采用纯 ASCII + CRLF + `%~dp0` 相对路径解析，**完整兼容中文用户名与含空格路径**；PowerShell 安装脚本无需预装 Node.js 亦可直接部署。

#### 方式一：PowerShell（推荐）

```powershell
git clone https://github.com/NanmiCoder/qwen-skin-plugin.git "$HOME\.qianwen-skins\repo"
cd "$HOME\.qianwen-skins\repo"

# 零依赖安装（亦可使用 node scripts\install.mjs --json）
powershell -ExecutionPolicy Bypass -File scripts\install.ps1 -Json

# 启动千问桌面端换肤模式（也可在资源管理器直接双击 launch-qianwen-skin.bat）
& "$HOME\.qianwen-skins\launch-qianwen-skin.bat"
```

#### 方式二：CMD 命令提示符

```bat
git clone https://github.com/NanmiCoder/qwen-skin-plugin.git "%USERPROFILE%\.qianwen-skins\repo"
cd /d "%USERPROFILE%\.qianwen-skins\repo"

:: 首选 Node.js（备选：python scripts\install.py --json）
node scripts\install.mjs --json

:: 启动千问桌面端换肤模式
"%USERPROFILE%\.qianwen-skins\launch-qianwen-skin.bat"
```

**实时 DOM 注入自检（可选）**

```powershell
node "$HOME\.qianwen-skins\cdp-daemon.mjs" --status --json
```

> 自定义安装路径可设置环境变量 `QW_SKIN_QIANWEN_BIN`，端口冲突可设置 `QW_SKIN_CDP_PORT=19223`。

</details>

<details>
<summary><strong>Linux 手动安装（命令行）</strong></summary>

**1. 克隆仓库并执行零依赖安装器**

```bash
git clone https://github.com/NanmiCoder/qwen-skin-plugin.git ~/.qianwen-skins/repo
cd ~/.qianwen-skins/repo

# 首选（Node.js），备选：bash scripts/install.sh --json 或 python3 scripts/install.py --json
node scripts/install.mjs --json
```

**2. 启动千问桌面端换肤模式并核验注入状态**

```bash
bash ~/.qianwen-skins/launch-qianwen-skin.sh

# 可选：随时核验实时 DOM 注入状态
node ~/.qianwen-skins/cdp-daemon.mjs --status --json
```

> 如千问安装在自定义路径，执行前设置 `export QW_SKIN_QIANWEN_BIN=/path/to/qianwen`；端口冲突可设置 `export QW_SKIN_CDP_PORT=19223`。

</details>

<details>
<summary><strong>Chrome / Edge / Arc 千问网页版（MV3 扩展）</strong></summary>

执行上述任意平台的安装器后，预构建扩展包已同步到 `~/.qianwen-skins/extension`（Windows 为 `%USERPROFILE%\.qianwen-skins\extension`）：

1. 打开浏览器扩展页：`chrome://extensions`（Edge 为 `edge://extensions`）。
2. 开启右上角 **「开发者模式」**。
3. 点击 **「加载已解压的扩展程序」**，选择 `~/.qianwen-skins/extension` 目录。
4. 访问 [https://www.qianwen.com](https://www.qianwen.com) 即刻生效，按 `⌘⇧K` / `Ctrl+Shift+K` 随时切换皮肤。

</details>

<details>
<summary><strong>无 Git 环境：直接下载 ZIP 安装</strong></summary>

1. 直接下载仓库源码包：[qwen-skin-plugin-main.zip](https://github.com/NanmiCoder/qwen-skin-plugin/archive/refs/heads/main.zip)。
2. 解压后注意 GitHub ZIP 会多包一层目录——请**进入内层的 `qwen-skin-plugin-main/` 目录**（确认该目录下直接包含 `scripts/install.mjs` 与 `SKILL.md`）。
3. 在内层目录打开终端，按系统运行对应安装命令：

   ```bash
   # macOS / Linux
   bash scripts/install.sh --json
   ```

   ```powershell
   # Windows PowerShell
   powershell -ExecutionPolicy Bypass -File scripts\install.ps1 -Json
   ```

4. 部署完成后，按上方对应系统说明运行一次 `~/.qianwen-skins/launch-qianwen-skin.*` 让皮肤立即生效（或在浏览器加载 `~/.qianwen-skins/extension`）；之后正常打开千问会自动带皮肤。

</details>

### 一键彻底卸载

全程**不改动千问本体文件**，卸载时**无需杀进程或重启千问**——会自动实时还原当前界面为 100% 原版、注销自动换肤的后台守护（LaunchAgent / 登录启动项 / autostart）并清空 `~/.qianwen-skins/` 目录。

最简单的方式：在千问桌面端打开皮肤设置（`⌘⇧K` / `Ctrl+Shift+K`）→「彻底卸载与本地缓存清理」→ 点 **「彻底卸载」** 并确认，几秒内皮肤、配置、后台守护和全部文件都会删除干净，之后也不会被重新创建。

也可以直接对千问说：

```text
帮我彻底卸载千问大小姐皮肤，按 SKILL.md 实时还原界面并清理 ~/.qianwen-skins/
```

<details>
<summary><strong>macOS / Linux 命令行一键卸载</strong></summary>

```bash
# macOS（也可在 Finder 直接双击该文件）
bash ~/.qianwen-skins/uninstall-qianwen-skin.command

# Linux
bash ~/.qianwen-skins/uninstall-qianwen-skin.sh

# 若一键卸载器已被删除，可在仓库目录执行兜底卸载：
# node scripts/install.mjs --uninstall --purge-repo --json
```

</details>

<details>
<summary><strong>Windows 一键卸载（PowerShell / CMD）</strong></summary>

```powershell
# PowerShell（也可在资源管理器直接双击 uninstall-qianwen-skin.bat）
cmd /c "$HOME\.qianwen-skins\uninstall-qianwen-skin.bat" --no-pause

# 仓库兜底卸载：
# powershell -ExecutionPolicy Bypass -File scripts\install.ps1 -Uninstall -PurgeRepo -Json
```

```bat
:: CMD 命令提示符
cmd /c "%USERPROFILE%\.qianwen-skins\uninstall-qianwen-skin.bat" --no-pause
```

</details>

- **千问界面内即时卸除**：按 `⌘⇧K`（Windows 为 `Ctrl+Shift+K`）→「兼容与安全」→ 点击 **「清空并卸除」**（或直接按 `⌘⇧0` / `Ctrl+Shift+0` 一键回退原版）。
- **Chrome / Edge 网页版**：打开 `chrome://extensions`，在「千问皮肤工坊」卡片点击 **「移除」** 即可 100% 清理。

---

## 换肤对比与全屏开场

完整保留千问桌面端原生 **1:1 居中对话布局与全部功能入口**，通过左侧柔雾遮罩（Scrim）守住阅读清晰度（旗舰皮肤实测主字对比度 **15.13:1**、按钮 **9.98:1**，全线通过 WCAG AA 校验），同时让千问大小姐自然融入右侧视觉焦点：

<p align="center">
  <img src="./assets/readme/before-after.jpg" width="100%" alt="千问桌面端换肤前后 1:1 实机对比" />
</p>

启动千问时播放 **`100vw × 100vh` 全屏「终帧即壁纸」五拍开场**：主题笔触从大小姐的瞳孔出发，沿壁纸真实边缘勾出线稿 → 主题遮罩把壁纸染成全彩 → 瞳孔点睛、标题落款 → 画面最后一帧与壁纸层**逐像素对齐**，侧栏与输入框原地分层浮现，没有任何硬切（支持按次 / 每日首次 / 彻底关闭，随时按 `Esc` 平滑跳过）：

<p align="center">
  <img src="./assets/readme/intro-five-beats.jpg" width="100%" alt="终帧即壁纸五拍开场：瞳孔光点、鎏金勾线、青花釉显影、点睛落款、主界面浮现" />
</p>

<details>
<summary><strong>七套皮肤各自的开场手法 · 给宣传片卡点用的时间轴</strong></summary>

<br/>

| 皮肤 | 勾线 | 显影 | 点睛 / 落款 |
|---|---|---|---|
| **默认 · 帘影流光** | 淡紫线稿从瞳孔描出，连帘幕的柔和褶皱也一起勾出；显影前黑场抽空、耳坠 → 唇角 → 左眼 → 瞳孔四连闪特写 | 闪白冲击，一道暖金光缝沿画中斜光劈开成全彩 | 「千问大小姐 · 驾到」被光「擦亮」，紫色天鹅绒帘幕横扫拂过，落到宽屏壁纸上，侧栏与输入框分层入场 |
| 01 青花星穹 | 星点闪烁，鎏金线从瞳孔向外描 | 青花釉色从折扇晕开，釉裂金边 + 金粉 | 扇面扫光，鎏金字逐字点亮 |
| 02 云间茶会 | 香芋紫拉花线稿 | 奶茶旋涡从杯口卷开 | 「千问帮我」，珍珠落下弹跳成省略号 |
| 03 赛博霓虹 | 全息扫描线自上而下扫出线框 | 切片故障 + RGB 分离锁定全彩 | 准星锁定瞳孔 `LINK · OK`，标题乱码解码 |
| 04 落樱书阁 | 绯色线稿，零星花瓣 | 一阵风把花瓣吹过画面，花瓣经过处留下颜色 | 暮光斜扫，字随风落定 |
| 05 墨韵宣纸 | 毛笔飞白勾线 | 六滴墨在宣纸上晕染成画 | 竖排行书 + 朱砂「千问」印落下 |
| 06 暖金夜读 | 琥珀暖线 | 灯芯闪两下点燃，暖光圈照亮整间书房 | 光尘浮动，字从光里浮出 |

开场是 `t → 画面` 的确定性函数，固定节拍点如下（秒，可整体用 `timeScale` 缩放或用 `cues` 逐个对齐到音乐）：

```js
IntroEngine.cues
// { spark: 0.36, draw: 0.5, reveal: 2.24, glint: 3.56, handoff: 5.3, end: 6.15 }
//   瞳孔光点      勾线起笔    显影爆发      点睛落款      交还主界面      结束
```

帘影流光（`veil`）默认开启「蓄力抽空」：显影前 1.5s 黑场，在显影前 1.0 / 0.6 / 0.4 / 0.2s 四连闪特写（皮肤包 `intro.crops` 指定 4 个位置，缺省围绕瞳孔自动取），显影瞬间闪白 + 镜头冲击；未自定义 `cues.reveal` 时，显影及之后的节拍整体顺延 1.5s（`opts.stutter: false` 可关闭）。

</details>

---

## 7 套内置主题总览

围绕「千问大小姐」打造 **7 套深浅主题**（5 暗 + 2 浅），安装后默认是「帘影流光」：大小姐从紫色帘幕后探出身来、一道暖金光缝劈开画面的电影开场，结束后直接落在同一张宽屏壁纸上，**全部预置内置、零延迟瞬切**（按 `⌘⇧K` / `Ctrl+Shift+K`），每套均具备独立壁纸构图、专属开场手法与主题粒子风场，并完成 **日常对话 / 工作台 / 技能广场 / 文件面板 / 独立设置窗口** 的深浅全表面适配：

<table>
  <tr>
    <td colspan="2" valign="top">
      <img src="./assets/readme/skin-07-velvet-veil.jpg" width="100%" alt="帘影流光 Velvet Veil" />
      <p>
        <strong>帘影流光 · Velvet Veil</strong> &nbsp;<code>暗色</code> <code>默认主题</code><br/>
        默认主题：大小姐从紫色天鹅绒帘幕后探出身来，一道暖金光缝劈开画面；帘幕扫过后落在宽屏壁纸上（大小姐拢袖端坐丝绒扶手椅），人物让位右侧、左侧深紫暗场托住文字，主字对比度 15.75:1。
      </p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="./assets/readme/skin-01-porcelain-starlight.jpg" width="100%" alt="01 青花星穹 Porcelain Starlight" />
      <p>
        <strong>01 青花星穹 · Porcelain Starlight</strong> &nbsp;<code>暗色</code> <code>经典旗舰</code><br/>
        深靛夜空 × 鎏金折扇微光，鎏金勾线 + 青花釉晕开开场，实测主字对比度 15.13:1。
      </p>
    </td>
    <td width="50%" valign="top">
      <img src="./assets/readme/skin-02-cloud-milktea.jpg" width="100%" alt="02 云间茶会 Cloud Milktea" />
      <p>
        <strong>02 云间茶会 · Cloud Milktea</strong> &nbsp;<code>浅色</code> <code>日间护眼</code><br/>
        「请全国人民喝奶茶」热梗瓷白浅紫主题，奶茶旋涡显影 + 珍珠弹跳开场，对比度 15.88:1 清爽护眼。
      </p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="./assets/readme/skin-03-neon-cyber.jpg" width="100%" alt="03 赛博霓虹 Neon Cyber" />
      <p>
        <strong>03 赛博霓虹 · Neon Cyber</strong> &nbsp;<code>暗色</code> <code>机能极客</code><br/>
        青紫全息折扇 × 机能直角工作台，全息扫描 + 切片故障 + 准星锁瞳开场，对比度 16.26:1 极客拉满。
      </p>
    </td>
    <td width="50%" valign="top">
      <img src="./assets/readme/skin-04-sakura-twilight.jpg" width="100%" alt="04 落樱书阁 Sakura Twilight" />
      <p>
        <strong>04 落樱书阁 · Sakura Twilight</strong> &nbsp;<code>暗色</code> <code>浪漫氛围</code><br/>
        暮樱紫霞与木栏庭院电影光感，花瓣随风吹过即显色的开场，柔和温暖不刺目。
      </p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="./assets/readme/skin-05-ink-jade.jpg" width="100%" alt="05 墨韵宣纸 Ink Jade" />
      <p>
        <strong>05 墨韵宣纸 · Ink Jade</strong> &nbsp;<code>浅色</code> <code>极简办公</code><br/>
        新中式宣纸留白 × 飞白勾线、墨滴晕染与朱砂「千问」落印开场，16.03:1 徽墨对比度，长文办公首选。
      </p>
    </td>
    <td width="50%" valign="top">
      <img src="./assets/readme/skin-06-amber-atelier.jpg" width="100%" alt="06 暖金夜读 Amber Atelier" />
      <p>
        <strong>06 暖金夜读 · Amber Atelier</strong> &nbsp;<code>暗色</code> <code>深夜沉浸</code><br/>
        酒红胡桃书房 × 琥珀台灯与黄铜浑天仪微光，灯芯点燃照亮书房的开场，越夜越沉浸。
      </p>
    </td>
  </tr>
</table>

> 想在浏览器里单独预览全部 7 套风格与开场？运行 `python3 preview/serve.py 18441` 后访问 `http://127.0.0.1:18441/preview/`。

---

## DIY 专属皮肤包

参考 [`CC-haha`](https://github.com/NanmiCoder/claude-code-haha) 便携皮肤包机制，内置 **「AI 制作提示词」+「零依赖 `.qwskin.zip` / `skin.json` 导入导出」**，两步把任意角色或配色变成专属千问皮肤：

1. **复制提示词交给 AI**：按 `⌘⇧K` →「皮肤方案」→ **「复制 AI 制作提示词」**，发给千问工作助理 / Claude Code / Codex / Antigravity 并附上主题想法，AI 会自动生成壁纸、立绘、配色并打包 `<slug>.qwskin.zip`。
2. **拖入预览并一键启用**：将 `.qwskin.zip`（或 `skin.json` / JSON 代码块）拖入「自定义与外部皮肤包」，完成 **16:9 实景预览 + WCAG 对比度评分 + 图片魔数校验** 后即可启用（本地 IndexedDB 持久化，支持随时打包导出分享）。

```text
my-custom-skin.qwskin.zip
├── skin.json                    # 必填：仅需 10 个核心 --ty-* 色值，其余界面变量自动派生
└── assets/                      # 可选：本地图片（PNG / JPEG / WebP，单张 <= 6 MB，整包 <= 18 MB）
    ├── wallpaper.jpg            # 推荐 16:9 宽屏，主角靠右 65%~85%，左侧留负空间承托文字
    ├── intro-portrait.png       # 可选（旧版兼容）：没有壁纸时才用；开场默认直接演出 wallpaper.jpg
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
       ├── intro-portrait.png     # 可选（旧版兼容）：没有壁纸时才用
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

## 独立外观设置中心

全部控制项、开场舞台与立绘挂件均采用 **Shadow DOM 隔离渲染**，既会自动语义挂载到千问左下角设置菜单，也提供可拖拽悬浮入口与全局快捷键，不与千问原生样式冲突：

<p align="center">
  <img src="./assets/readme/settings-showcase.jpg" width="100%" alt="Shadow DOM 独立外观与皮肤设置中心界面实拍" />
</p>

| 控制项 / 快捷键 | 说明 |
|---|---|
| **皮肤秒切 & DIY 导入** | 一键切换 7 套内置皮肤或回退原版；支持 AI 提示词复制、`.qwskin.zip` / `skin.json` 拖拽预览导入与导出分享 |
| **全屏开场控制** | 独立开关与频次策略（每次启动 / 每日首次 / 每次刷新），支持随时一键全屏试播 |
| **交互动效开关** | 鼠标点击光波/粒子、背景悬浮粒子与光轨、2.5D 背景轻视差均可逐项开关，尊重系统 `prefers-reduced-motion` |
| **视觉精调 & 对比度守卫** | 实时调节壁纸透明度、毛玻璃、阅读遮罩、构图对齐与强调色，内置 WCAG AA 对比度红线检测 |
| **`⌘⇧K` / `Ctrl+Shift+K`** | 随时呼出或收起「外观与皮肤」独立设置中心 |
| **`⌘⇧0` / `Ctrl+Shift+0`** | **紧急熔断**：一键停用全部换肤效果，瞬间恢复 100% 原版千问 |
| **`Esc`** | 立即跳过正在播放的全屏开场动画 |

---

## 抗升级三层架构

基于实测的千问桌面端 Chromium 内核与 `@ali/qianwen-theme` 语义主题系统构建三层防线，兼顾抗官方升级与日常对话零干扰：

<p align="center">
  <img src="./assets/readme/architecture-flow.svg" width="100%" alt="千问大小姐换肤插件三层抗升级架构流程图" />
</p>

1. **挂载层零侵入 · 脱离式 CDP 零干扰**：不触碰 `Qianwen.app` / `Qianwen.exe` 签名文件；桌面端采用 **「瞬时注入即断连（Instant Inject & Disconnect）+ 浏览器级 `Target` 事件监听」** 脱离式 CDP 守护（`cdp-daemon.mjs`），**不在主千问页面保留常驻 DevTools 会话**，彻底杜绝对千问日常对话签名接口的干扰（零 `EX015` 报错、零超时），仅对独立设置窗按需同步；网页版走标准 MV3 扩展，资产独立常驻 `~/.qianwen-skins/`，官方更新不掉皮。
2. **样式层零 Hash 依赖 · 全表面适配**：绝不硬编码 Webpack 编译生成的随机 Hash 类名，统一覆写 `@ali/qianwen-theme` 语义 CSS 变量（`--ty-*`）与语义属性，深度覆盖日常对话、工作台、技能广场、文件面板与独立设置窗的深浅双主题。
3. **控制层三重自愈 + 紧急熔断**：语义挂载原生设置入口 + 左下角独立入口 + 全局快捷键 `⌘⇧K` 三重保障，配合 `cdp-daemon.mjs --status` 实机核验与 `⌘⇧0` 一键回退原版。

> 深入底层原理与皮肤包 Schema 规范，请参阅 [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) 与 [`docs/PLUGIN_CONTRACT.md`](./docs/PLUGIN_CONTRACT.md)。

---

## 开发扩展与本地预览

除了直接导入 `.qwskin.zip`，向仓库贡献第 7 套及更多内置皮肤也**无需改动任何引擎代码**：

1. 在 `skins/` 下新建 `skins/<nn>-<slug>/`，放入 `skin.json`（`schemaVersion: 1`）与 `assets/`（`wallpaper.jpg`、`intro-portrait.png`、`mascot-chibi.png`、`mascot-fullbody.png`）。
2. 确保 `skin.json` 不含 `url(` / `@import` / `javascript:` 等危险关键字，且文字对比度满足 WCAG AA 门禁。
3. 运行零依赖构建、7 项自动化质检与本地同步：

```bash
node scripts/build-extension.mjs
node tests/verify-plugin.mjs
node scripts/install.mjs
```

<details>
<summary><strong>展开查看项目目录结构</strong></summary>

```text
qwen-skin-plugin/
├── SKILL.md                      # 千问 / AI Agent 直读跨平台自动安装与卸载指令
├── AGENTS.md                     # 多 Agent 自动安装与多皮肤扩展约定
├── assets/
│   ├── themes/                   # 主题壁纸与透明立绘素材
│   └── readme/                   # README 实机截图、主视觉展板与抗升级架构 SVG
├── skins/
│   ├── 01-porcelain-starlight/   # 01 青花星穹（暗色旗舰）
│   ├── 02-cloud-milktea/         # 02 云间茶会（浅色护眼 · 奶茶热梗）
│   ├── 03-neon-cyber/            # 03 赛博霓虹（暗色机能）
│   ├── 04-sakura-twilight/       # 04 落樱书阁（暗色暮霞）
│   ├── 05-ink-jade/              # 05 墨韵宣纸（浅色极简）
│   └── 06-amber-atelier/         # 06 暖金夜读（暗色书房）
├── extension/                    # 预构建就绪的 Chromium MV3 扩展包（含皮肤包编解码与 IndexedDB 存储）
├── preview/                      # 本地多套风格交互选型与开场预览工作室
├── scripts/
│   ├── cdp-daemon.mjs            # 零依赖跨平台脱离式 CDP 桌面端注入守护与实机自检引擎
│   ├── install.mjs               # 跨平台零依赖安装与卸载器（macOS / Windows / Linux · Node.js）
│   ├── install.py                # 跨平台零依赖安装与卸载器（macOS / Windows / Linux · Python 3）
│   ├── install.ps1               # Windows 原生 PowerShell 零依赖安装与卸载器
│   ├── install.sh                # macOS / Linux Bash 快捷安装脚本
│   └── build-extension.mjs       # 零依赖多皮肤自动构建打包脚本
├── tests/
│   ├── verify-plugin.mjs         # 契约、WCAG AA、零 Hash、脱离式 CDP 与便携皮肤包质检门禁（7/7）
│   └── e2e-harness.html          # 真实千问 DOM 端到端联调测试页
└── docs/
    ├── ARCHITECTURE.md           # 千问桌面端底层实测与三层抗升级架构文档
    └── PLUGIN_CONTRACT.md        # 声明式皮肤包与运行时接口契约
```

</details>
