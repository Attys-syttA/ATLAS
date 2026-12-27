@echo off
setlocal
title ATLAS 2.2.13 - Ketnyelvu proba - Bilingual preview
cd /d "%~dp0panel\atlas" || exit /b 1
if "%~1"=="--check" (
  node bemutato.mjs --check
  exit /b
)
if "%~1"=="--headless" (
  node bemutato.mjs --headless
  exit /b
)
node bemutato.mjs
if errorlevel 1 pause
