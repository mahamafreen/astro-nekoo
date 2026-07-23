@echo off
setlocal
cd /d "%~dp0"

echo.
echo =============================================
echo   AstroNeko: Ninja of the Stars - Launcher
echo =============================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo Node.js was not found.
  echo Install Node.js 20 LTS from nodejs.org, then run this file again.
  echo.
  pause
  exit /b 1
)

if not exist "package.json" (
  echo package.json is missing from this folder.
  echo Extract the complete ZIP, then run START_GAME.bat from the extracted root folder.
  echo.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Installing project dependencies...
  call npm install
  if errorlevel 1 goto :install_error
)

echo Starting AstroNeko...
echo Open the local URL shown below, normally http://localhost:3000/
echo.
call npm run dev
exit /b %errorlevel%

:install_error
echo.
echo Dependency installation failed. Review the npm message above, then try again.
pause
exit /b 1
