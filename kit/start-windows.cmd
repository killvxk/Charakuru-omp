@echo off
rem Charakuru launcher for Windows: double-click to start the app and open it in the browser.
chcp 65001 >nul
title Charakuru きゃらくる
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 goto nonode
node -e "process.exit(Number(process.versions.node.split('.')[0])>=22?0:1)"
if errorlevel 1 goto oldnode
node scripts/launch.mjs
if errorlevel 1 pause
exit /b
:nonode
echo Node.js が見つかりません。https://nodejs.org/ から LTS 版（22 以上）を入れてから、もう一度開いてください。
echo Node.js was not found. Install the LTS version (22 or later) from https://nodejs.org/ and open this file again.
pause
exit /b 1
:oldnode
for /f "delims=" %%v in ('node --version') do set CHARAKURU_NODE=%%v
echo Node.js 22 以上が必要です（今は %CHARAKURU_NODE%）。https://nodejs.org/ から LTS 版を入れてから、もう一度開いてください。
echo Node.js 22 or later is required (found %CHARAKURU_NODE%). Install the LTS version from https://nodejs.org/ and open this file again.
pause
exit /b 1
