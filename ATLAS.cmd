@echo off
setlocal
cd /d "%~dp0" || exit /b 1
if "%~1"=="--codex-chat" (
  node panel\atlas\atlas.mjs --codex-chat
  exit /b
)
if "%~1"=="--check" (
  node panel\atlas\atlas.mjs --check
  exit /b
)
if "%~1"=="--headless" (
  node panel\atlas\atlas.mjs --headless
  exit /b
)
node panel\atlas\atlas.mjs
if errorlevel 1 pause
