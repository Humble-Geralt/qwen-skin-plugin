# qwen-skin-plugin · Windows PowerShell 零依赖一键安装脚本
# 用法：powershell -ExecutionPolicy Bypass -File scripts\install.ps1

param(
  [string]$TargetDir = "$env:USERPROFILE\.qianwen-skins\extension",
  [switch]$NoClipboard,
  [switch]$Json
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
$SourceExt = Join-Path $RepoRoot "extension"

if (-not (Test-Path (Join-Path $SourceExt "manifest.json"))) {
  Write-Error "未找到扩展目录: $SourceExt"
  exit 1
}

if (Test-Path $TargetDir) {
  Remove-Item -Recurse -Force $TargetDir
}
New-Item -ItemType Directory -Force -Path $TargetDir | Out-Null
Copy-Item -Path (Join-Path $SourceExt "*") -Destination $TargetDir -Recurse -Force

# Detect Qianwen.exe on Windows
$Candidates = @(
  "$env:LOCALAPPDATA\Programs\Qianwen\Qianwen.exe",
  "$env:LOCALAPPDATA\Qianwen\Application\Qianwen.exe",
  "$env:LOCALAPPDATA\Qianwen\Qianwen.exe",
  "$env:ProgramFiles\Qianwen\Application\Qianwen.exe",
  "$env:ProgramFiles\Qianwen\Qianwen.exe",
  "${env:ProgramFiles(x86)}\Qianwen\Application\Qianwen.exe"
)
$QianwenExe = $null
foreach ($c in $Candidates) {
  if ($c -and (Test-Path $c)) {
    $QianwenExe = $c
    break
  }
}

$BaseDir = Split-Path -Parent $TargetDir
$BatPath = Join-Path $BaseDir "启动千问-大小姐皮肤.bat"
$ExeForBat = if ($QianwenExe) { $QianwenExe } else { "%LOCALAPPDATA%\Programs\Qianwen\Qianwen.exe" }
$BatContent = "@echo off`r`nchcp 65001 >nul`r`nstart `"`" `"$ExeForBat`" --load-extension=`"$TargetDir`"`r`n"
Set-Content -Path $BatPath -Value $BatContent -Encoding UTF8

$Copied = $false
if (-not $NoClipboard) {
  try {
    Set-Clipboard -Value $TargetDir
    $Copied = $true
  } catch {}
}

if ($Json) {
  @{
    ok = $true
    platform = "windows"
    extensionPath = $TargetDir
    copiedToClipboard = $Copied
    qianwenExe = $QianwenExe
    launcherPath = $BatPath
    relaunchCommand = "`"$ExeForBat`" --load-extension=`"$TargetDir`""
  } | ConvertTo-Json -Depth 4
} else {
  Write-Host ""
  Write-Host "✦ 千问大小姐换肤插件 · Windows 安装完成" -ForegroundColor Cyan
  Write-Host "✓ 抗升级扩展目录: $TargetDir" -ForegroundColor Green
  if ($Copied) { Write-Host "  (路径已自动复制到剪贴板，可直接 Ctrl+V 粘贴)" -ForegroundColor DarkGray }
  Write-Host "✓ 一键启动脚本  : $BatPath" -ForegroundColor Green
  Write-Host ""
  Write-Host "【方式一 · 永久生效】在千问 AI浏览器打开 chrome://extensions → 开启开发者模式 → 加载已解压的扩展程序 → 粘贴 $TargetDir"
  Write-Host "【方式二 · 立即体验】退出千问后双击运行 $BatPath"
  Write-Host "快捷键：Ctrl+Shift+K 打开皮肤设置 | Ctrl+Shift+0 一键回退原版 | Esc 跳过开场"
}
