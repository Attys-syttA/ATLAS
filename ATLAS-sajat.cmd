@echo off
setlocal
title ATLAS 2.2.11 - Sajat mappa / My workspace
cd /d "%~dp0panel\atlas" || exit /b 1
if "%~1"=="--check" (
  node sajat.mjs --check
  exit /b
)
node sajat.mjs
if errorlevel 1 pause
