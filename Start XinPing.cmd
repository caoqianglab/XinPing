@echo off
setlocal EnableExtensions DisableDelayedExpansion
if not exist "%~dp0XinPing.html" (
  echo Extract the complete package before starting XinPing.
  pause
  exit /b 1
)
start "" "%~dp0XinPing.html"
exit /b 0

