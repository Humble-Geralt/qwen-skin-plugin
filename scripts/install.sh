#!/usr/bin/env bash
# ==============================================================================
# qwen-skin-plugin · macOS 零侵入安装 / 更新脚本
# ------------------------------------------------------------------------------
# 原则：绝不修改 /Applications/Qianwen.app 内部任何文件（保持原签名完整），
#      将构建产物同步至独立持久化目录 ~/.qianwen-skins/extension，
#      千问客户端自动升级时皮肤与设置均不会丢失。
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
SOURCE_EXT_DIR="$REPO_ROOT/extension"
TARGET_DIR="${QWEN_SKIN_TARGET_DIR:-$HOME/.qianwen-skins/extension}"
QIANWEN_APP="/Applications/Qianwen.app"
OPEN_FINDER=0

usage() {
  cat <<'EOF'
用法: ./scripts/install.sh [选项]

选项:
  --target <dir>   指定安装目标目录（默认: ~/.qianwen-skins/extension）
  --open           同步完成后在 Finder 中打开目标父目录，便于选择加载
  -h, --help       显示本帮助信息
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --target)
      [[ $# -ge 2 ]] || { echo "错误: --target 需要传入目录路径" >&2; exit 1; }
      TARGET_DIR="$2"
      shift 2
      ;;
    --open)
      OPEN_FINDER=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "未知参数: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

# Terminal colors (auto-disabled on non-TTY or NO_COLOR)
if [[ -t 1 && -z "${NO_COLOR:-}" ]]; then
  C_RESET=$'\033[0m'
  C_BOLD=$'\033[1m'
  C_GOLD=$'\033[38;5;221m'
  C_BLUE=$'\033[38;5;111m'
  C_GREEN=$'\033[38;5;114m'
  C_YELLOW=$'\033[38;5;222m'
  C_DIM=$'\033[2m'
else
  C_RESET=""; C_BOLD=""; C_GOLD=""; C_BLUE=""; C_GREEN=""; C_YELLOW=""; C_DIM=""
fi

echo ""
echo "${C_GOLD}${C_BOLD}✦ 千问大小姐换肤插件 · 零侵入安装 / 更新向导${C_RESET}"
echo "${C_DIM}──────────────────────────────────────────────────────────────${C_RESET}"

# 1. Check Node.js
if ! command -v node >/dev/null 2>&1; then
  echo "错误: 未检测到 Node.js，请先安装 Node.js (>= 18) 后重试。" >&2
  exit 1
fi

# 2. Build extension bundle
echo "${C_BLUE}▶ [1/3] 构建扩展与皮肤包...${C_RESET}"
node "$REPO_ROOT/scripts/build-extension.mjs"

if [[ ! -d "$SOURCE_EXT_DIR" ]]; then
  echo "错误: 构建完成后仍未找到扩展目录: $SOURCE_EXT_DIR" >&2
  exit 1
fi

# 3. Sync extension/ -> ~/.qianwen-skins/extension (outside Qianwen.app!)
echo "${C_BLUE}▶ [2/3] 同步至抗升级独立目录: ${C_BOLD}$TARGET_DIR${C_RESET}"
mkdir -p "$TARGET_DIR"

if command -v rsync >/dev/null 2>&1; then
  rsync -a --delete --exclude '.DS_Store' "$SOURCE_EXT_DIR/" "$TARGET_DIR/"
else
  rm -rf "$TARGET_DIR"
  mkdir -p "$TARGET_DIR"
  cp -R "$SOURCE_EXT_DIR/." "$TARGET_DIR/"
  find "$TARGET_DIR" -name '.DS_Store' -delete 2>/dev/null || true
fi

echo "${C_GREEN}✓ 同步完成（未修改 /Applications/Qianwen.app 内任何文件）${C_RESET}"

if [[ ! -f "$TARGET_DIR/manifest.json" ]]; then
  echo "${C_YELLOW}⚠ 提示: 当前目录尚缺少 manifest.json，请确认仓库核心扩展文件完整后再加载。${C_RESET}"
fi

# 4. Detect /Applications/Qianwen.app version (read-only!)
echo ""
echo "${C_BLUE}▶ [3/3] 检测本机千问客户端环境...${C_RESET}"
if [[ -d "$QIANWEN_APP" && -f "$QIANWEN_APP/Contents/Info.plist" ]]; then
  QW_VER="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$QIANWEN_APP/Contents/Info.plist" 2>/dev/null || echo '未知版本')"
  echo "${C_GREEN}✓ 已检测到千问桌面端: /Applications/Qianwen.app (v${QW_VER})${C_RESET}"
  echo "${C_DIM}  说明: 扩展存放在独立目录 ${TARGET_DIR}，千问后续自动升级不会清除皮肤。${C_RESET}"
else
  echo "${C_YELLOW}ℹ 未在 /Applications/Qianwen.app 检测到千问桌面端（仍可直接用于 Chrome / Edge 千问网页版）。${C_RESET}"
fi

# 5. Print clear installation instructions
cat <<EOF

${C_GOLD}${C_BOLD}══════════════════════════════════════════════════════════════${C_RESET}
${C_BOLD}安装与启用指南（3 步零侵入完成）${C_RESET}
${C_GOLD}${C_BOLD}══════════════════════════════════════════════════════════════${C_RESET}

${C_BOLD}【方式一 · 推荐】加载到千问桌面端（Qianwen.app 内置 AI 浏览器）${C_RESET}
  1. 打开千问桌面端，切到内置 AI 浏览器，在地址栏访问：
     ${C_BLUE}chrome://extensions${C_RESET}
  2. 打开页面右上角的「${C_BOLD}开发者模式${C_RESET}」开关。
  3. 点击左上角「${C_BOLD}加载已解压的扩展程序${C_RESET}」，在弹出的目录选择框中按 ${C_BOLD}⌘⇧G${C_RESET}，
     粘贴并选择以下路径：
     ${C_GREEN}${TARGET_DIR}${C_RESET}
  4. 回到千问对话界面刷新（或重开窗口）即可触发全屏代码绘人开场动画！

${C_BOLD}【方式二 · 可选】单行命令行测试启动（支持 Chromium --load-extension）${C_RESET}
  ${C_DIM}# 适合快速验收或开发联调（请先完全退出正在运行的千问桌面端）${C_RESET}
  ${C_BLUE}/Applications/Qianwen.app/Contents/MacOS/Qianwen --load-extension="${TARGET_DIR}"${C_RESET}

${C_BOLD}【方式三】浏览器千问网页版（Chrome / Edge / Arc）${C_RESET}
  1. 打开 ${C_BLUE}chrome://extensions${C_RESET}（Edge 为 ${C_BLUE}edge://extensions${C_RESET}），开启「开发者模式」。
  2. 点击「加载已解压的扩展程序」，同样选择：
     ${C_GREEN}${TARGET_DIR}${C_RESET}
  3. 打开 ${C_BLUE}https://www.qianwen.com${C_RESET} 即刻生效。

${C_BOLD}常用快捷键${C_RESET}
  • ${C_GOLD}⌘⇧K${C_RESET} (Windows: Ctrl+Shift+K)  打开 / 关闭「千问大小姐」皮肤与动效设置中心
  • ${C_GOLD}⌘⇧0${C_RESET} (Windows: Ctrl+Shift+0)  紧急关闭皮肤、一键回退千问原版界面
  • ${C_GOLD}Esc${C_RESET}                          立即跳过全屏开场动画

${C_DIM}小贴士: 运行 "open $(dirname "$TARGET_DIR")" 可直接在 Finder 查看已安装目录。${C_RESET}
EOF

if [[ "$OPEN_FINDER" -eq 1 ]] && command -v open >/dev/null 2>&1; then
  open "$(dirname "$TARGET_DIR")"
fi
