#!/bin/bash
# Cloud-session setup: Node 24, npm deps, and the Electron binary.
set -euo pipefail

if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

cd "$CLAUDE_PROJECT_DIR"

# nvm.sh trips on set -u
export NVM_DIR=/opt/nvm
set +u
source "$NVM_DIR/nvm.sh"
nvm install 24 >/dev/null
nvm use 24 >/dev/null
set -u

NODE_BIN="$(dirname "$(nvm which 24)")"
echo "export PATH=\"$NODE_BIN:\$PATH\"" >> "$CLAUDE_ENV_FILE"

npm install --no-save --no-audit --no-fund

# Electron's postinstall can't download through the session proxy, so fetch the
# zip with curl and verify it against the package's own checksums.
ELECTRON_DIR=node_modules/electron
VERSION="$(node -p "require('./$ELECTRON_DIR/package.json').version")"
if [ "$(cat "$ELECTRON_DIR/dist/version" 2>/dev/null)" != "$VERSION" ] || [ ! -x "$ELECTRON_DIR/dist/electron" ]; then
  ZIP="electron-v$VERSION-linux-x64.zip"
  TMP="$(mktemp -d)"
  trap 'rm -rf "$TMP"' EXIT

  curl -fsSL --retry 4 -o "$TMP/$ZIP" \
    "https://github.com/electron/electron/releases/download/v$VERSION/$ZIP"

  EXPECTED="$(node -p "require('./$ELECTRON_DIR/checksums.json')['$ZIP']")"
  echo "$EXPECTED  $TMP/$ZIP" | sha256sum -c --quiet -

  rm -rf "$ELECTRON_DIR/dist"
  node -e "
    const fs = require('fs'), path = require('path');
    const dir = path.resolve(process.argv[2]);
    require('extract-zip')(process.argv[1], { dir: path.join(dir, 'dist') }).then(() => {
      const dts = path.join(dir, 'dist', 'electron.d.ts');
      if (fs.existsSync(dts)) fs.renameSync(dts, path.join(dir, 'electron.d.ts'));
      fs.writeFileSync(path.join(dir, 'path.txt'), 'electron');
    });
  " "$TMP/$ZIP" "$ELECTRON_DIR"
fi
