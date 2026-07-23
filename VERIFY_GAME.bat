@echo off
setlocal
cd /d "%~dp0"

echo.
echo =============================================
echo   AstroNeko - Tests and Production Build
echo =============================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo Node.js was not found. Install Node.js 20 LTS first.
  pause
  exit /b 1
)

if not exist "package.json" (
  echo package.json is missing from this folder.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Installing project dependencies...
  call npm install
  if errorlevel 1 goto :failed
)

call npm test
if errorlevel 1 goto :failed

call npm run build
if errorlevel 1 goto :failed

echo.
echo Verification completed successfully.
pause
exit /b 0

:failed
echo.
echo Verification failed. Review the message above.
pause
exit /b 1
