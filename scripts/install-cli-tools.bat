@echo off
setlocal enabledelayedexpansion

echo ========================================
echo  BaxCode CLI Tools Installer
echo ========================================
echo.

cd /d "%~dp0"
set "PROJECT_DIR=%cd%\.."
set "TOOLS_DIR=%PROJECT_DIR%\cli-tools"

if not exist "%TOOLS_DIR%" mkdir "%TOOLS_DIR%"

:: ── Detect Architecture ──────────────────────────────────────────
set "ARCH_NORM=x64"
if "%PROCESSOR_ARCHITECTURE%"=="ARM64" set "ARCH_NORM=arm64"
echo [INFO] Platform: win32-%ARCH_NORM%

:: ── Ensure Node.js runtime ───────────────────────────────────────
set "NODE_BIN=%TOOLS_DIR%\runtime\node.exe"
set "NODE_VERSION=v20.18.1"

if exist "%NODE_BIN%" (
  echo [OK]   Node.js runtime exists
  goto :node_ready
)

echo [INFO] Downloading Node.js %NODE_VERSION% for win-%ARCH_NORM% ...
if not exist "%TOOLS_DIR%\runtime" mkdir "%TOOLS_DIR%\runtime"

set "NODE_DIST=node-%NODE_VERSION%-win-%ARCH_NORM%"
set "NODE_URL=https://nodejs.org/dist/%NODE_VERSION%/%NODE_DIST%.zip"
set "TMP_ZIP=%TEMP%\%NODE_DIST%.zip"

powershell -Command "Invoke-WebRequest -Uri '%NODE_URL%' -OutFile '%TMP_ZIP%'"
powershell -Command "Expand-Archive -Path '%TMP_ZIP%' -DestinationPath '%TEMP%\%NODE_DIST%' -Force"
copy "%TEMP%\%NODE_DIST%\%NODE_DIST%\node.exe" "%NODE_BIN%" >nul
rmdir /s /q "%TEMP%\%NODE_DIST%" 2>nul
del "%TMP_ZIP%" 2>nul

echo [OK]   Node.js installed
:node_ready

:: ── Install tools ────────────────────────────────────────────────
echo.

call :install_tool "claude-code"   "@anthropic-ai/claude-code@latest"  "Claude Code"
call :install_tool "codex-cli"     "@openai/codex@latest"              "Codex CLI"
call :install_tool "kimi-code"     "@moonshot-ai/kimi-code@latest"     "Kimi Code"
call :install_tool "gemini-cli"    "@google/gemini-cli@latest"         "Gemini CLI"
call :install_tool "qwen-code"     "@qwen-code/qwen-code@latest"      "Qwen Code"
call :install_tool "codebuddy-cli" "@tencent-ai/codebuddy-code@latest" "CodeBuddy"

echo.
call :install_hermes

echo.
call :create_launchers

echo.
echo ========================================
echo  Installation Summary
echo ========================================

for %%t in (claude codex kimi-cli gemini qwen codebuddy hermes) do (
  if exist "%TOOLS_DIR%\%%t.cmd" (
    echo   [OK]   %%t
  ) else (
    echo   [MISS] %%t
  )
)

echo.
echo Done! Run any tool from cli-tools\^<tool-name^>.cmd
echo.
goto :eof

:: ── install_tool(dir, package, display_name) ─────────────────────
:install_tool
set "DIR_NAME=%~1"
set "PACKAGE=%~2"
set "DISPLAY=%~3"

echo [INFO] Installing %DISPLAY% ...

if exist "%TOOLS_DIR%\%DIR_NAME%\node_modules" (
  echo [WARN] %DISPLAY% already installed, skipping
  goto :eof
)

if not exist "%TOOLS_DIR%\%DIR_NAME%" mkdir "%TOOLS_DIR%\%DIR_NAME%"
echo {} > "%TOOLS_DIR%\%DIR_NAME%\package.json"

pushd "%TOOLS_DIR%\%DIR_NAME%"
where pnpm >nul 2>&1
if %errorlevel%==0 (
  pnpm add %PACKAGE% --node-linker hoisted 2>&1 | findstr /v "warn"
) else (
  npm install %PACKAGE% --no-save 2>&1 | findstr /v "warn"
)
popd

echo [OK]   %DISPLAY% installed
goto :eof

:: ── install_hermes ───────────────────────────────────────────────
:install_hermes
echo [INFO] Installing Hermes Agent ...

if exist "%TOOLS_DIR%\hermes.exe" (
  echo [WARN] hermes.exe already exists, skipping
  goto :eof
)

where python >nul 2>&1
if %errorlevel% neq 0 (
  where python3 >nul 2>&1
  if %errorlevel% neq 0 (
    echo [WARN] Python not found — skipping Hermes
    goto :eof
  )
  set "PY_CMD=python3"
) else (
  set "PY_CMD=python"
)

echo [INFO] Building Hermes standalone exe ...
set "VENV_DIR=%TOOLS_DIR%\.hermes-build-env"
%PY_CMD% -m venv "%VENV_DIR%"
"%VENV_DIR%\Scripts\pip" install --quiet hermes-agent pyinstaller

"%VENV_DIR%\Scripts\pyinstaller" --onefile --name hermes ^
  --hidden-import hermes_cli --hidden-import hermes_cli.main ^
  --hidden-import hermes_bootstrap --hidden-import hermes_constants ^
  --hidden-import hermes_state --hidden-import hermes_time ^
  --hidden-import hermes_logging ^
  "%VENV_DIR%\Lib\site-packages\hermes_cli\main.py" ^
  --distpath "%TOOLS_DIR%" --workpath "%TEMP%\hermes-build" --specpath "%TEMP%" 2>&1 | findstr /i "completed success"

rmdir /s /q "%VENV_DIR%" 2>nul
rmdir /s /q "%TEMP%\hermes-build" 2>nul
del "%TEMP%\hermes.spec" 2>nul

if exist "%TOOLS_DIR%\hermes.exe" (
  echo [OK]   Hermes Agent built
) else (
  echo [WARN] Hermes build may have failed
)
goto :eof

:: ── create_launchers ─────────────────────────────────────────────
:create_launchers
echo [INFO] Creating launcher scripts ...

:: Claude Code — native binary
(
  echo @ECHO off
  echo SETLOCAL
  echo SET "SCRIPT_DIR=%%~dp0"
  echo SET "EXE=%%SCRIPT_DIR%%claude-code\node_modules\@anthropic-ai\claude-code\bin\claude.exe"
  echo IF EXIST "%%EXE%%" ^( "%%EXE%%" %%* ^) ELSE ^( ECHO Claude Code not found ^& EXIT /B 1 ^)
  echo ENDLOCAL
) > "%TOOLS_DIR%\claude.cmd"

:: Codex CLI
(
  echo @ECHO off
  echo SETLOCAL
  echo SET "SCRIPT_DIR=%%~dp0"
  echo SET "NODE=%%SCRIPT_DIR%%runtime\node.exe"
  echo SET "ENTRY=%%SCRIPT_DIR%%codex-cli\node_modules\@openai\codex\bin\codex.js"
  echo IF EXIST "%%NODE%%" ^( "%%NODE%%" "%%ENTRY%%" %%* ^) ELSE ^( ECHO Codex runtime not found ^& EXIT /B 1 ^)
  echo ENDLOCAL
) > "%TOOLS_DIR%\codex.cmd"

:: Kimi Code
(
  echo @ECHO off
  echo SETLOCAL
  echo SET "SCRIPT_DIR=%%~dp0"
  echo SET "NODE=%%SCRIPT_DIR%%runtime\node.exe"
  echo SET "ENTRY=%%SCRIPT_DIR%%kimi-code\node_modules\@moonshot-ai\kimi-code\dist\main.mjs"
  echo IF EXIST "%%NODE%%" ^( "%%NODE%%" "%%ENTRY%%" %%* ^) ELSE ^( ECHO Kimi runtime not found ^& EXIT /B 1 ^)
  echo ENDLOCAL
) > "%TOOLS_DIR%\kimi-cli.cmd"

:: Gemini CLI
(
  echo @ECHO off
  echo SETLOCAL
  echo SET "SCRIPT_DIR=%%~dp0"
  echo SET "NODE=%%SCRIPT_DIR%%runtime\node.exe"
  echo SET "ENTRY=%%SCRIPT_DIR%%gemini-cli\node_modules\@google\gemini-cli\bundle\gemini.js"
  echo IF EXIST "%%NODE%%" ^( "%%NODE%%" "%%ENTRY%%" %%* ^) ELSE ^( ECHO Gemini runtime not found ^& EXIT /B 1 ^)
  echo ENDLOCAL
) > "%TOOLS_DIR%\gemini.cmd"

:: Qwen Code
(
  echo @ECHO off
  echo SETLOCAL
  echo SET "SCRIPT_DIR=%%~dp0"
  echo SET "NODE=%%SCRIPT_DIR%%runtime\node.exe"
  echo SET "ENTRY=%%SCRIPT_DIR%%qwen-code\node_modules\@qwen-code\qwen-code\cli.js"
  echo IF EXIST "%%NODE%%" ^( "%%NODE%%" "%%ENTRY%%" %%* ^) ELSE ^( ECHO Qwen runtime not found ^& EXIT /B 1 ^)
  echo ENDLOCAL
) > "%TOOLS_DIR%\qwen.cmd"

:: CodeBuddy
(
  echo @ECHO off
  echo SETLOCAL
  echo SET "SCRIPT_DIR=%%~dp0"
  echo SET "NODE=%%SCRIPT_DIR%%runtime\node.exe"
  echo SET "ENTRY=%%SCRIPT_DIR%%codebuddy-cli\node_modules\@tencent-ai\codebuddy-code\bin\codebuddy"
  echo IF EXIST "%%NODE%%" ^( "%%NODE%%" "%%ENTRY%%" %%* ^) ELSE ^( ECHO CodeBuddy runtime not found ^& EXIT /B 1 ^)
  echo ENDLOCAL
) > "%TOOLS_DIR%\codebuddy.cmd"

:: Hermes
(
  echo @ECHO off
  echo SETLOCAL
  echo SET "SCRIPT_DIR=%%~dp0"
  echo IF EXIST "%%SCRIPT_DIR%%hermes.exe" ^( "%%SCRIPT_DIR%%hermes.exe" %%* ^) ELSE ^( ECHO Hermes not found ^& EXIT /B 1 ^)
  echo ENDLOCAL
) > "%TOOLS_DIR%\hermes.cmd"

echo [OK]   Launcher scripts created
goto :eof
