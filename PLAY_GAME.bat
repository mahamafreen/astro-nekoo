@echo off
setlocal
cd /d "%~dp0"

echo.
echo =============================================
echo   AstroNeko 4.0 - Play Prebuilt Release
echo =============================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo Node.js was not found.
  echo Install Node.js 20 LTS, then run this file again.
  echo.
  pause
  exit /b 1
)

if not exist "dist\index.html" (
  echo The prebuilt game is incomplete: dist\index.html is missing.
  echo Extract the complete ZIP into a fresh folder and try again.
  echo.
  pause
  exit /b 1
)

set PORT=4173
start "" /b cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:%PORT%/"
node tools\static-server.mjs
exit /b %errorlevel%
