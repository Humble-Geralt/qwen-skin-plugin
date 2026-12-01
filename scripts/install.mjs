#!/usr/bin/env node
/**
 * qwen-skin-plugin · Cross-Platform Upgrade-Safe Installer (macOS / Windows / Linux)
 *
 * Zero external dependencies. Runs identically on Darwin, Win32, and Linux:
 *   node scripts/install.mjs [--target <dir>] [--skip-build] [--no-launcher] [--json] [--uninstall]
 *
 * Designed to be executed either directly by users OR automatically by Qianwen's
 * built-in Agent ("工作助理") when a user pastes this GitHub repository URL into chat.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const SOURCE_EXT_DIR = path.join(ROOT_DIR, 'extension');
const BUILD_SCRIPT = path.join(ROOT_DIR, 'scripts', 'build-extension.mjs');

const PLATFORM = process.platform; // 'darwin' | 'win32' | 'linux'
const HOME_DIR = os.homedir();
const DEFAULT_BASE_DIR = path.join(HOME_DIR, '.qianwen-skins');
const DEFAULT_TARGET_DIR = path.join(DEFAULT_BASE_DIR, 'extension');

function parseArgs(argv) {
  const opts = {
    target: DEFAULT_TARGET_DIR,
    skipBuild: false,
    createLauncher: true,
    json: false,
    uninstall: false,
    copyClipboard: true,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--target' && argv[i + 1]) {
      opts.target = path.resolve(argv[++i]);
    } else if (a === '--skip-build') {
      opts.skipBuild = true;
    } else if (a === '--no-launcher') {
      opts.createLauncher = false;
    } else if (a === '--no-clipboard') {
      opts.copyClipboard = false;
    } else if (a === '--json') {
      opts.json = true;
    } else if (a === '--uninstall') {
      opts.uninstall = true;
    } else if (a === '-h' || a === '--help') {
      console.log(`Usage: node scripts/install.mjs [options]
  --target <dir>   Install extension directory (default: ${DEFAULT_TARGET_DIR})
  --skip-build     Skip running scripts/build-extension.mjs (use pre-built extension/)
  --no-launcher    Skip creating OS-native 1-click --load-extension launcher
  --no-clipboard   Skip copying target path to clipboard
  --json           Emit machine-readable JSON summary (ideal for Qianwen / AI Agents)
  --uninstall      Remove installed extension & launchers from target base dir`);
      process.exit(0);
    }
  }
  return opts;
}

function copyDirRecursive(src, dst) {
  fs.rmSync(dst, { recursive: true, force: true });
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.name === '.DS_Store' || entry.name === 'Thumbs.db') continue;
    const sPath = path.join(src, entry.name);
    const dPath = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(sPath, dPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(sPath, dPath);
    }
  }
}

function detectQianwenApp() {
  if (PLATFORM === 'darwin') {
    const appPath = '/Applications/Qianwen.app';
    const binPath = path.join(appPath, 'Contents', 'MacOS', 'Qianwen');
    const verFile = path.join(appPath, 'Contents', 'Resources', 'VERSION');
    if (fs.existsSync(binPath)) {
      let version = null;
      if (fs.existsSync(verFile)) {
        const raw = fs.readFileSync(verFile, 'utf8');
        const map = {};
        for (const line of raw.split(/\r?\n/)) {
          const m = /^([A-Z]+)=(\d+)$/.exec(line.trim());
          if (m) map[m[1]] = m[2];
        }
        if (map.MAJOR) version = `${map.MAJOR}.${map.MINOR || 0}.${map.BUILD || 0}.${map.PATCH || 0}`;
      }
      return { found: true, platform: 'macos', appPath, binPath, version };
    }
    return { found: false, platform: 'macos', appPath, binPath: null, version: null };
  }

  if (PLATFORM === 'win32') {
    const localAppData = process.env.LOCALAPPDATA || path.join(HOME_DIR, 'AppData', 'Local');
    const programFiles = process.env.ProgramFiles || 'C:\\Program Files';
    const programFilesX86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    const candidates = [
      path.join(localAppData, 'Programs', 'Qianwen', 'Qianwen.exe'),
      path.join(localAppData, 'Qianwen', 'Application', 'Qianwen.exe'),
      path.join(localAppData, 'Qianwen', 'Qianwen.exe'),
      path.join(programFiles, 'Qianwen', 'Application', 'Qianwen.exe'),
      path.join(programFiles, 'Qianwen', 'Qianwen.exe'),
      path.join(programFilesX86, 'Qianwen', 'Application', 'Qianwen.exe'),
      path.join(programFilesX86, 'Qianwen', 'Qianwen.exe'),
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) {
        return { found: true, platform: 'windows', appPath: path.dirname(c), binPath: c, version: null };
      }
    }
    return { found: false, platform: 'windows', appPath: null, binPath: null, version: null };
  }

  // Linux
  const linuxCandidates = [
    '/usr/bin/qianwen',
    '/usr/local/bin/qianwen',
    '/opt/Qianwen/qianwen',
    '/opt/qianwen/qianwen',
    path.join(HOME_DIR, '.local', 'bin', 'qianwen'),
  ];
  for (const c of linuxCandidates) {
    if (fs.existsSync(c)) {
      return { found: true, platform: 'linux', appPath: path.dirname(c), binPath: c, version: null };
    }
  }
  return { found: false, platform: 'linux', appPath: null, binPath: null, version: null };
}

function tryCopyToClipboard(text) {
  try {
    if (PLATFORM === 'darwin') {
      const r = spawnSync('pbcopy', [], { input: text, encoding: 'utf8', timeout: 2000 });
      return r.status === 0;
    }
    if (PLATFORM === 'win32') {
      const r = spawnSync('clip', [], { input: text, encoding: 'utf8', timeout: 2000, shell: true });
      return r.status === 0;
    }
    // Linux: try wl-copy, xclip, xsel
    for (const [cmd, args] of [
      ['wl-copy', []],
      ['xclip', ['-selection', 'clipboard']],
      ['xsel', ['--clipboard', '--input']],
    ]) {
      const r = spawnSync(cmd, args, { input: text, encoding: 'utf8', timeout: 2000 });
      if (r.status === 0) return true;
    }
  } catch {
    // Ignore clipboard unavailability in headless environments
  }
  return false;
}

function createOsLauncher(targetExtDir, qianwenInfo) {
  const baseDir = path.dirname(targetExtDir);
  fs.mkdirSync(baseDir, { recursive: true });

  if (PLATFORM === 'darwin') {
    const bin = qianwenInfo.binPath || '/Applications/Qianwen.app/Contents/MacOS/Qianwen';
    const launcherPath = path.join(baseDir, '启动千问-大小姐皮肤.command');
    const script = `#!/usr/bin/env bash
set -euo pipefail
EXT_DIR="${targetExtDir.replace(/"/g, '\\"')}"
QW_BIN="${bin.replace(/"/g, '\\"')}"
if [[ ! -x "$QW_BIN" ]]; then
  echo "未找到千问桌面端：$QW_BIN"
  exit 1
fi
echo "✦ 正在以「千问大小姐」皮肤模式启动千问..."
nohup "$QW_BIN" --load-extension="$EXT_DIR" >/dev/null 2>&1 &
disown || true
`;
    fs.writeFileSync(launcherPath, script, { mode: 0o755 });
    return {
      launcherPath,
      relaunchCommand: `"${bin}" --load-extension="${targetExtDir}"`,
    };
  }

  if (PLATFORM === 'win32') {
    const bin = qianwenInfo.binPath || '%LOCALAPPDATA%\\Programs\\Qianwen\\Qianwen.exe';
    const launcherPath = path.join(baseDir, '启动千问-大小姐皮肤.bat');
    const bat = `@echo off\r\nchcp 65001 >nul\r\nset "EXT_DIR=${targetExtDir}"\r\nset "QW_BIN=${bin}"\r\nif not exist "%QW_BIN%" (\r\n  echo 未自动定位到 Qianwen.exe，请在脚本中修改 QW_BIN 路径或通过 chrome://extensions 加载：%EXT_DIR%\r\n  pause\r\n  exit /b 1\r\n)\r\nstart "" "%QW_BIN%" --load-extension="%EXT_DIR%"\r\n`;
    fs.writeFileSync(launcherPath, bat, 'utf8');
    return {
      launcherPath,
      relaunchCommand: `"${bin}" --load-extension="${targetExtDir}"`,
    };
  }

  // Linux
  const bin = qianwenInfo.binPath || 'qianwen';
  const launcherPath = path.join(baseDir, 'launch-qianwen-skin.sh');
  const sh = `#!/usr/bin/env bash
set -euo pipefail
EXT_DIR="${targetExtDir.replace(/"/g, '\\"')}"
exec "${bin}" --load-extension="$EXT_DIR" "$@"
`;
  fs.writeFileSync(launcherPath, sh, { mode: 0o755 });
  return {
    launcherPath,
    relaunchCommand: `"${bin}" --load-extension="${targetExtDir}"`,
  };
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const baseDir = path.dirname(opts.target);

  if (opts.uninstall) {
    fs.rmSync(opts.target, { recursive: true, force: true });
    for (const f of [
      '启动千问-大小姐皮肤.command',
      '启动千问-大小姐皮肤.bat',
      'launch-qianwen-skin.sh',
    ]) {
      fs.rmSync(path.join(baseDir, f), { force: true });
    }
    if (opts.json) {
      console.log(JSON.stringify({ ok: true, action: 'uninstall', removed: opts.target }, null, 2));
    } else {
      console.log(`✓ 已卸载千问皮肤扩展目录: ${opts.target}`);
    }
    return;
  }

  // Step 1: Build if scripts/build-extension.mjs exists & not skipped
  let buildStatus = 'pre-built';
  if (!opts.skipBuild && fs.existsSync(BUILD_SCRIPT) && fs.existsSync(path.join(ROOT_DIR, 'skins'))) {
    try {
      execFileSync(process.execPath, [BUILD_SCRIPT], {
        cwd: ROOT_DIR,
        stdio: opts.json ? 'pipe' : 'inherit',
      });
      buildStatus = 'rebuilt';
    } catch (err) {
      if (!fs.existsSync(path.join(SOURCE_EXT_DIR, 'manifest.json'))) {
        throw err;
      }
      buildStatus = 'fallback-prebuilt';
    }
  }

  if (!fs.existsSync(path.join(SOURCE_EXT_DIR, 'manifest.json'))) {
    throw new Error(`未找到可安装的扩展清单: ${path.join(SOURCE_EXT_DIR, 'manifest.json')}`);
  }

  // Step 2: Copy cleanly to upgrade-safe user directory
  copyDirRecursive(SOURCE_EXT_DIR, opts.target);

  // Read bundled skin list
  let skins = [];
  const indexFile = path.join(opts.target, 'skins', 'index.json');
  if (fs.existsSync(indexFile)) {
    try {
      const idx = JSON.parse(fs.readFileSync(indexFile, 'utf8'));
      skins = (idx.skins || []).map(s => ({ id: s.id, name: s.name, baseGround: s.baseGround }));
    } catch {
      skins = [];
    }
  }

  // Step 3: Detect Qianwen binary & create OS-native launcher
  const qianwen = detectQianwenApp();
  const launcher = opts.createLauncher ? createOsLauncher(opts.target, qianwen) : null;
  const copiedToClipboard = opts.copyClipboard ? tryCopyToClipboard(opts.target) : false;

  const summary = {
    ok: true,
    platform: PLATFORM,
    buildStatus,
    extensionPath: opts.target,
    copiedToClipboard,
    skins,
    qianwen,
    launcherPath: launcher ? launcher.launcherPath : null,
    relaunchCommand: launcher ? launcher.relaunchCommand : null,
    activation: {
      permanentRecommended: [
        '在千问桌面端进入内置 AI浏览器，地址栏打开 chrome://extensions',
        '打开右上角「开发者模式」开关',
        `点击「加载已解压的扩展程序」，选择目录：${opts.target}`,
        '返回千问对话页面刷新，即可触发全屏代码绘人开场动画（⌘⇧K / Ctrl+Shift+K 打开设置）',
      ],
      instantCliOption: launcher ? launcher.relaunchCommand : null,
    },
    shortcuts: {
      openSettings: PLATFORM === 'darwin' ? 'Cmd+Shift+K' : 'Ctrl+Shift+K',
      emergencyRevert: PLATFORM === 'darwin' ? 'Cmd+Shift+0' : 'Ctrl+Shift+0',
      skipIntro: 'Esc',
    },
  };

  if (opts.json) {
    console.log(JSON.stringify(summary, null, 2));
    return;
  }

  const osLabel = PLATFORM === 'darwin' ? 'macOS' : PLATFORM === 'win32' ? 'Windows' : 'Linux';
  console.log('');
  console.log(`✦ 千问大小姐换肤插件 · 跨平台安装完成 (${osLabel})`);
  console.log('──────────────────────────────────────────────────────────────');
  console.log(`✓ 抗升级扩展目录: ${opts.target}${copiedToClipboard ? '  (已自动复制到剪贴板！)' : ''}`);
  console.log(`✓ 已装载皮肤数量: ${skins.length} 套 (${skins.map(s => s.name).join('、') || '默认'})`);
  if (qianwen.found) {
    console.log(`✓ 检测到千问客户端: ${qianwen.binPath}${qianwen.version ? ` (v${qianwen.version})` : ''}`);
  } else {
    console.log('ℹ 未在默认路径检测到千问桌面端（同样完全支持 Chrome / Edge / Arc 千问网页版）');
  }
  if (launcher) {
    console.log(`✓ 已生成一键启动器: ${launcher.launcherPath}`);
  }
  console.log('');
  console.log('【方式一 · 推荐永久生效（抗重启 & 抗升级）】');
  console.log('  1. 在千问内打开「AI浏览器」，地址栏访问：chrome://extensions');
  console.log('  2. 打开右上角「开发者模式」→ 点击「加载已解压的扩展程序」');
  console.log(`  3. 粘贴并选择目录：${opts.target}`);
  console.log('  4. 切回千问对话页刷新即刻生效！');
  console.log('');
  console.log('【方式二 · 免手点一键启动体验（--load-extension）】');
  if (launcher) {
    console.log(`  直接双击运行：${launcher.launcherPath}`);
    console.log(`  或退出千问后执行：${launcher.relaunchCommand}`);
  }
  console.log('');
  console.log(`常用快捷键：${summary.shortcuts.openSettings} 打开皮肤设置 | ${summary.shortcuts.emergencyRevert} 紧急回退原版 | Esc 跳过开场`);
}

try {
  main();
} catch (err) {
  console.error(`[install.mjs] 安装失败: ${err && err.message ? err.message : err}`);
  process.exit(1);
}
