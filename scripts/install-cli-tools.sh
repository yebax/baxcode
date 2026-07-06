#!/bin/bash
# BaxCode CLI Tools Installer — cross-platform (Linux/macOS), x64/arm64
# Usage: cd scripts && bash install-cli-tools.sh
#        or: bash scripts/install-cli-tools.sh
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
TOOLS_DIR="$PROJECT_DIR/cli-tools"

mkdir -p "$TOOLS_DIR"
cd "$TOOLS_DIR"

# ── Colors ────────────────────────────────────────────────────────
RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; CYAN='\033[0;36m'; NC='\033[0m'
info()  { echo -e "${CYAN}[INFO]${NC} $*"; }
ok()    { echo -e "${GREEN}[OK]${NC}   $*"; }
warn()  { echo -e "${YELLOW}[WARN]${NC} $*"; }
fail()  { echo -e "${RED}[FAIL]${NC} $*"; }

# ── Detect OS & Arch ─────────────────────────────────────────────
detect_platform() {
  OS="$(uname -s)"
  ARCH="$(uname -m)"

  case "$OS" in
    Linux*)   PLATFORM="linux" ;;
    Darwin*)  PLATFORM="darwin" ;;
    *)        fail "Unsupported OS: $OS"; exit 1 ;;
  esac

  case "$ARCH" in
    x86_64|amd64)  ARCH_NORM="x64" ;;
    aarch64|arm64) ARCH_NORM="arm64" ;;
    *)             fail "Unsupported architecture: $ARCH"; exit 1 ;;
  esac

  info "Platform: $PLATFORM-$ARCH_NORM"
}

# ── Ensure Node.js runtime ────────────────────────────────────────
NODE_VERSION="v20.18.1"
ensure_node() {
  NODE_BIN="$TOOLS_DIR/runtime/node"

  if [ -x "$NODE_BIN" ]; then
    ok "Node.js runtime exists: $NODE_BIN"
    return
  fi

  info "Downloading Node.js $NODE_VERSION for $PLATFORM-$ARCH_NORM ..."
  mkdir -p runtime

  NODE_DIST="node-${NODE_VERSION}-${PLATFORM}-${ARCH_NORM}"
  NODE_URL="https://nodejs.org/dist/${NODE_VERSION}/${NODE_DIST}.tar.gz"

  TMP_TAR="/tmp/${NODE_DIST}.tar.gz"
  curl -fSL "$NODE_URL" -o "$TMP_TAR"
  tar -xzf "$TMP_TAR" -C /tmp
  cp "/tmp/${NODE_DIST}/bin/node" "$NODE_BIN"
  chmod +x "$NODE_BIN"
  rm -rf "/tmp/${NODE_DIST}" "$TMP_TAR"

  ok "Node.js installed: $("$NODE_BIN" --version)"
}

NPM_CMD=""
# ── Ensure pnpm ───────────────────────────────────────────────────
ensure_pnpm() {
  if command -v pnpm &>/dev/null; then
    NPM_CMD="pnpm"
    ok "pnpm found: $(pnpm --version)"
    return
  fi

  info "pnpm not found, using npm as fallback"
  NPM_CMD="npm"
}

# ── Install a tool via npm/pnpm ───────────────────────────────────
install_tool() {
  local dir_name="$1"
  local package="$2"
  local display_name="$3"

  info "Installing $display_name ..."

  if [ -d "$TOOLS_DIR/$dir_name/node_modules" ]; then
    warn "$display_name already installed, skipping (delete cli-tools/$dir_name/ to reinstall)"
    return
  fi

  mkdir -p "$TOOLS_DIR/$dir_name"
  echo '{}' > "$TOOLS_DIR/$dir_name/package.json"

  (
    cd "$TOOLS_DIR/$dir_name"
    if [ "$NPM_CMD" = "pnpm" ]; then
      pnpm add "$package" --node-linker hoisted 2>&1 | tail -1
    else
      npm install "$package" --no-save 2>&1 | tail -1
    fi
  )

  ok "$display_name installed"
}

# ── Create launcher scripts ───────────────────────────────────────
create_launchers() {
  info "Creating launcher scripts ..."

  cat > "$TOOLS_DIR/claude" <<'LAUNCHER'
#!/bin/bash
set -e
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
EXE="$SCRIPT_DIR/claude-code/node_modules/@anthropic-ai/claude-code/bin/claude"
[ -f "$EXE" ] && exec "$EXE" "$@" || { echo "Claude Code not found"; exit 1; }
LAUNCHER
  chmod +x "$TOOLS_DIR/claude"

  cat > "$TOOLS_DIR/codex" <<'LAUNCHER'
#!/bin/bash
set -e
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
NODE="$SCRIPT_DIR/runtime/node"
ENTRY="$SCRIPT_DIR/codex-cli/node_modules/@openai/codex/bin/codex.js"
[ -f "$NODE" ] && exec "$NODE" "$ENTRY" "$@" || { echo "Codex runtime not found"; exit 1; }
LAUNCHER
  chmod +x "$TOOLS_DIR/codex"

  cat > "$TOOLS_DIR/kimi-cli" <<'LAUNCHER'
#!/bin/bash
set -e
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
NODE="$SCRIPT_DIR/runtime/node"
ENTRY="$SCRIPT_DIR/kimi-code/node_modules/@moonshot-ai/kimi-code/dist/main.mjs"
[ -f "$NODE" ] && exec "$NODE" "$ENTRY" "$@" || { echo "Kimi runtime not found"; exit 1; }
LAUNCHER
  chmod +x "$TOOLS_DIR/kimi-cli"

  cat > "$TOOLS_DIR/gemini" <<'LAUNCHER'
#!/bin/bash
set -e
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
NODE="$SCRIPT_DIR/runtime/node"
ENTRY="$SCRIPT_DIR/gemini-cli/node_modules/@google/gemini-cli/bundle/gemini.js"
[ -f "$NODE" ] && exec "$NODE" "$ENTRY" "$@" || { echo "Gemini runtime not found"; exit 1; }
LAUNCHER
  chmod +x "$TOOLS_DIR/gemini"

  cat > "$TOOLS_DIR/qwen" <<'LAUNCHER'
#!/bin/bash
set -e
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
NODE="$SCRIPT_DIR/runtime/node"
ENTRY="$SCRIPT_DIR/qwen-code/node_modules/@qwen-code/qwen-code/cli.js"
[ -f "$NODE" ] && exec "$NODE" "$ENTRY" "$@" || { echo "Qwen runtime not found"; exit 1; }
LAUNCHER
  chmod +x "$TOOLS_DIR/qwen"

  cat > "$TOOLS_DIR/codebuddy" <<'LAUNCHER'
#!/bin/bash
set -e
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
NODE="$SCRIPT_DIR/runtime/node"
ENTRY="$SCRIPT_DIR/codebuddy-cli/node_modules/@tencent-ai/codebuddy-code/bin/codebuddy"
[ -f "$NODE" ] && exec "$NODE" "$ENTRY" "$@" || { echo "CodeBuddy runtime not found"; exit 1; }
LAUNCHER
  chmod +x "$TOOLS_DIR/codebuddy"

  # Also create .cmd launchers for cross-platform build
  for tool_pair in \
    "claude|claude-code/node_modules/@anthropic-ai/claude-code/bin/claude.exe|Claude Code|native" \
    "codex|codex-cli/node_modules/@openai/codex/bin/codex.js|Codex|node" \
    "kimi-cli|kimi-code/node_modules/@moonshot-ai/kimi-code/dist/main.mjs|Kimi|node" \
    "gemini|gemini-cli/node_modules/@google/gemini-cli/bundle/gemini.js|Gemini|node" \
    "qwen|qwen-code/node_modules/@qwen-code/qwen-code/cli.js|Qwen|node" \
    "codebuddy|codebuddy-cli/node_modules/@tencent-ai/codebuddy-code/bin/codebuddy|CodeBuddy|node" \
    "hermes|hermes.exe|Hermes|native"; do

    IFS='|' read -r name entry display type <<< "$tool_pair"
    cmd_file="$TOOLS_DIR/${name}.cmd"

    if [ "$type" = "native" ]; then
      cat > "$cmd_file" <<CMD
@ECHO off
SETLOCAL
SET "SCRIPT_DIR=%~dp0"
SET "EXE=%SCRIPT_DIR%${entry}"
IF EXIST "%EXE%" ( "%EXE%" %* ) ELSE ( ECHO ${display} not found & EXIT /B 1 )
ENDLOCAL
CMD
    else
      cat > "$cmd_file" <<CMD
@ECHO off
SETLOCAL
SET "SCRIPT_DIR=%~dp0"
SET "NODE=%SCRIPT_DIR%runtime\node.exe"
SET "ENTRY=%SCRIPT_DIR%${entry}"
IF EXIST "%NODE%" ( "%NODE%" "%ENTRY%" %* ) ELSE ( ECHO ${display} runtime not found & EXIT /B 1 )
ENDLOCAL
CMD
    fi
  done

  ok "Launcher scripts created"
}

# ── Install Hermes Agent (Python → standalone exe) ────────────────
install_hermes() {
  info "Installing Hermes Agent ..."

  if [ -x "$TOOLS_DIR/hermes" ] && [ ! -d "$TOOLS_DIR/hermes" ]; then
    warn "hermes already exists, skipping"
    return
  fi

  if ! command -v python3 &>/dev/null && ! command -v python &>/dev/null; then
    warn "Python not found — skipping Hermes (install Python 3.11+ and rerun)"
    return
  fi

  PYTHON=$(command -v python3 || command -v python)

  PY_VER=$($PYTHON -c "import sys; print(f'{sys.version_info.major}.{sys.version_info.minor}')")
  PY_MAJOR=$(echo "$PY_VER" | cut -d. -f1)
  PY_MINOR=$(echo "$PY_VER" | cut -d. -f2)
  if [ "$PY_MAJOR" -lt 3 ] || ([ "$PY_MAJOR" -eq 3 ] && [ "$PY_MINOR" -lt 11 ]); then
    warn "Python $PY_VER found but 3.11+ required — skipping Hermes"
    return
  fi

  info "Using Python $PY_VER to build Hermes standalone ..."

  VENV_DIR="$TOOLS_DIR/.hermes-build-env"
  $PYTHON -m venv "$VENV_DIR"
  "$VENV_DIR/bin/pip" install --quiet hermes-agent pyinstaller

  ENTRY_POINT="$VENV_DIR/lib/python${PY_MAJOR}.${PY_MINOR}/site-packages/hermes_cli/main.py"

  "$VENV_DIR/bin/pyinstaller" \
    --onefile --name hermes \
    --hidden-import hermes_cli --hidden-import hermes_cli.main \
    --hidden-import hermes_bootstrap --hidden-import hermes_constants \
    --hidden-import hermes_state --hidden-import hermes_time \
    --hidden-import hermes_logging \
    "$ENTRY_POINT" \
    --distpath "$TOOLS_DIR" --workpath /tmp/hermes-build --specpath /tmp \
    2>&1 | tail -3

  rm -rf "$VENV_DIR" /tmp/hermes-build /tmp/hermes.spec

  if [ -x "$TOOLS_DIR/hermes" ]; then
    ok "Hermes Agent built: $(du -h "$TOOLS_DIR/hermes" | cut -f1)"
  else
    warn "Hermes build may have failed"
  fi
}

# ── Main ──────────────────────────────────────────────────────────
main() {
  echo ""
  echo "========================================"
  echo "  BaxCode CLI Tools Installer"
  echo "========================================"
  echo ""

  detect_platform
  ensure_node
  ensure_pnpm

  echo ""
  install_tool "claude-code"   "@anthropic-ai/claude-code@latest"  "Claude Code"
  install_tool "codex-cli"     "@openai/codex@latest"              "Codex CLI"
  install_tool "kimi-code"     "@moonshot-ai/kimi-code@latest"     "Kimi Code"
  install_tool "gemini-cli"    "@google/gemini-cli@latest"         "Gemini CLI"
  install_tool "qwen-code"     "@qwen-code/qwen-code@latest"      "Qwen Code"
  install_tool "codebuddy-cli" "@tencent-ai/codebuddy-code@latest" "CodeBuddy"
  echo ""
  install_hermes
  echo ""
  create_launchers

  echo ""
  echo "========================================"
  echo "  Installation Summary"
  echo "========================================"
  for tool in claude codex kimi-cli gemini qwen codebuddy hermes; do
    if [ -x "$TOOLS_DIR/$tool" ] || [ -f "$TOOLS_DIR/${tool}.cmd" ]; then
      printf "  ${GREEN}%-12s${NC} OK\n" "$tool"
    else
      printf "  ${RED}%-12s${NC} MISSING\n" "$tool"
    fi
  done
  echo ""
  echo "Run any tool: cli-tools/<tool-name> --help"
  echo ""
}

main "$@"
