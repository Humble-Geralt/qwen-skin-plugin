#!/usr/bin/env python3
"""
qwen-skin-plugin · Cross-Platform Zero-Dependency Python Installer (macOS / Windows / Linux)
Fallback twin of scripts/install.mjs for environments where Python 3 is available without Node.js.
"""

import argparse
import json
import os
import platform
import shutil
import stat
import subprocess
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
SOURCE_EXT_DIR = ROOT_DIR / "extension"
SYSTEM = platform.system().lower()  # 'darwin' | 'windows' | 'linux'
HOME = Path.home()
DEFAULT_TARGET = HOME / ".qianwen-skins" / "extension"


def copy_clean(src: Path, dst: Path) -> None:
    if dst.exists():
        shutil.rmtree(dst)
    shutil.copytree(
        src,
        dst,
        ignore=shutil.ignore_patterns(".DS_Store", "Thumbs.db"),
    )


def detect_qianwen() -> dict:
    if SYSTEM == "darwin":
        bin_path = Path("/Applications/Qianwen.app/Contents/MacOS/Qianwen")
        return {
            "found": bin_path.exists(),
            "platform": "macos",
            "binPath": str(bin_path) if bin_path.exists() else None,
        }
    if SYSTEM == "windows":
        local_app = Path(os.environ.get("LOCALAPPDATA", str(HOME / "AppData/Local")))
        pf = Path(os.environ.get("ProgramFiles", r"C:\Program Files"))
        pf86 = Path(os.environ.get("ProgramFiles(x86)", r"C:\Program Files (x86)"))
        for c in [
            local_app / "Programs/Qianwen/Qianwen.exe",
            local_app / "Qianwen/Application/Qianwen.exe",
            local_app / "Qianwen/Qianwen.exe",
            pf / "Qianwen/Application/Qianwen.exe",
            pf / "Qianwen/Qianwen.exe",
            pf86 / "Qianwen/Application/Qianwen.exe",
        ]:
            if c.exists():
                return {"found": True, "platform": "windows", "binPath": str(c)}
        return {"found": False, "platform": "windows", "binPath": None}

    for c in [
        Path("/usr/bin/qianwen"),
        Path("/usr/local/bin/qianwen"),
        Path("/opt/Qianwen/qianwen"),
        HOME / ".local/bin/qianwen",
    ]:
        if c.exists():
            return {"found": True, "platform": "linux", "binPath": str(c)}
    return {"found": False, "platform": "linux", "binPath": None}


def copy_clipboard(text: str) -> bool:
    try:
        if SYSTEM == "darwin":
            return subprocess.run(["pbcopy"], input=text.encode(), timeout=2).returncode == 0
        if SYSTEM == "windows":
            return subprocess.run(["clip"], input=text.encode("utf-16le"), timeout=2, shell=True).returncode == 0
        for cmd in (["wl-copy"], ["xclip", "-selection", "clipboard"], ["xsel", "--clipboard", "--input"]):
            if shutil.which(cmd[0]):
                return subprocess.run(cmd, input=text.encode(), timeout=2).returncode == 0
    except Exception:
        pass
    return False


def write_launcher(target: Path, qianwen: dict) -> tuple[str, str]:
    base = target.parent
    base.mkdir(parents=True, exist_ok=True)
    if SYSTEM == "darwin":
        bin_str = qianwen["binPath"] or "/Applications/Qianwen.app/Contents/MacOS/Qianwen"
        lp = base / "启动千问-大小姐皮肤.command"
        lp.write_text(
            f'#!/usr/bin/env bash\nset -euo pipefail\nnohup "{bin_str}" --load-extension="{target}" >/dev/null 2>&1 &\ndisown || true\n',
            encoding="utf-8",
        )
        lp.chmod(lp.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
        return str(lp), f'"{bin_str}" --load-extension="{target}"'

    if SYSTEM == "windows":
        bin_str = qianwen["binPath"] or r"%LOCALAPPDATA%\Programs\Qianwen\Qianwen.exe"
        lp = base / "启动千问-大小姐皮肤.bat"
        lp.write_text(
            f'@echo off\r\nchcp 65001 >nul\r\nstart "" "{bin_str}" --load-extension="{target}"\r\n',
            encoding="utf-8",
        )
        return str(lp), f'"{bin_str}" --load-extension="{target}"'

    bin_str = qianwen["binPath"] or "qianwen"
    lp = base / "launch-qianwen-skin.sh"
    lp.write_text(
        f'#!/usr/bin/env bash\nset -euo pipefail\nexec "{bin_str}" --load-extension="{target}" "$@"\n',
        encoding="utf-8",
    )
    lp.chmod(lp.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
    return str(lp), f'"{bin_str}" --load-extension="{target}"'


def main() -> None:
    parser = argparse.ArgumentParser(description="Cross-platform installer for qwen-skin-plugin")
    parser.add_argument("--target", default=str(DEFAULT_TARGET))
    parser.add_argument("--json", action="store_true")
    parser.add_argument("--no-clipboard", action="store_true")
    parser.add_argument("--uninstall", action="store_true")
    args = parser.parse_args()

    target = Path(args.target).expanduser().resolve()
    if args.uninstall:
        if target.exists():
            shutil.rmtree(target)
        out = {"ok": True, "action": "uninstall", "removed": str(target)}
        print(json.dumps(out, ensure_ascii=False, indent=2) if args.json else f"✓ 已卸载: {target}")
        return

    manifest = SOURCE_EXT_DIR / "manifest.json"
    if not manifest.exists():
        print(f"错误：未找到 {manifest}", file=sys.stderr)
        sys.exit(1)

    copy_clean(SOURCE_EXT_DIR, target)
    qianwen = detect_qianwen()
    launcher_path, relaunch_cmd = write_launcher(target, qianwen)
    copied = False if args.no_clipboard else copy_clipboard(str(target))

    skins = []
    idx_file = target / "skins" / "index.json"
    if idx_file.exists():
        data = json.loads(idx_file.read_text(encoding="utf-8"))
        skins = [{"id": s.get("id"), "name": s.get("name")} for s in data.get("skins", [])]

    summary = {
        "ok": True,
        "platform": SYSTEM,
        "extensionPath": str(target),
        "copiedToClipboard": copied,
        "skins": skins,
        "qianwen": qianwen,
        "launcherPath": launcher_path,
        "relaunchCommand": relaunch_cmd,
    }

    if args.json:
        print(json.dumps(summary, ensure_ascii=False, indent=2))
    else:
        print(f"✓ 千问大小姐换肤扩展已安装至: {target}" + (" (已复制到剪贴板)" if copied else ""))
        print(f"✓ 一键启动器: {launcher_path}")
        print(f"✓ 永久加载：千问 AI浏览器打开 chrome://extensions → 开启开发者模式 → 加载已解压的扩展程序 → 选择 {target}")


if __name__ == "__main__":
    main()
