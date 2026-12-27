@echo off
setlocal
pushd "%~dp0" || exit /b 1
set "nodebin=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin"
if exist "%nodebin%\node.exe" set "PATH=%nodebin%;%PATH%"
where node.exe >nul 2>&1
if errorlevel 1 (
  echo Node.js 24.14 or later is required. Please install Node.js 24 LTS.
  goto failed
)
if not exist "node_modules\playwright-core\package.json" (
  echo Dependencies missing. Please run pnpm install --frozen-lockfile first.
  goto failed
)
echo GameBar - starting the local game. Please wait for four Chrome windows...
if /i "%~1"=="--check" (
  node.exe tests\browser.ts --demo-check
) else (
  node.exe tests\browser.ts --demo
)
if errorlevel 1 goto failed
popd
exit /b 0
:failed
echo GameBar did not start. See details above.
if /i not "%~1"=="--check" pause
popd
exit /b 1
