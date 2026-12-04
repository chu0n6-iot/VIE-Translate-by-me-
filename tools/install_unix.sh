#!/usr/bin/env bash
set -euo pipefail

REPO="chu0n6-iot/VIE-Translate-by-me-"
TARGET_DIR="${HOME}/VIE-Translate-by-me-"
TMP_ZIP="/tmp/vie-translate-download.zip"
TMP_EXTRACT="/tmp/vie-translate-extract-$$"

echo "===================================================="
echo "  VIE-Translate (Translate Toad AI) - Setup / Update"
echo "  No Git required (macOS / Linux)"
echo "===================================================="

RELEASE_URL="https://github.com/${REPO}/releases/latest/download/VIE-Translate-latest.zip"
MAIN_URL="https://github.com/${REPO}/archive/refs/heads/main.zip"

echo "[1/3] Downloading VIE-Translate package..."
if ! curl -fsSL "$RELEASE_URL" -o "$TMP_ZIP"; then
  echo "      Falling back to main.zip..."
  curl -fsSL "$MAIN_URL" -o "$TMP_ZIP"
fi

echo "[2/3] Extracting into ${TARGET_DIR}..."
mkdir -p "$TMP_EXTRACT" "$TARGET_DIR"
if command -v unzip >/dev/null 2>&1; then
  unzip -qo "$TMP_ZIP" -d "$TMP_EXTRACT"
else
  python3 -m zipfile -e "$TMP_ZIP" "$TMP_EXTRACT"
fi

MANIFEST_PATH="$(find "$TMP_EXTRACT" -name manifest.json | head -n 1)"
if [ -z "$MANIFEST_PATH" ]; then
  echo "Error: manifest.json not found in archive." >&2
  exit 1
fi
SRC_ROOT="$(dirname "$MANIFEST_PATH")"
cp -R "${SRC_ROOT}/." "$TARGET_DIR/"

rm -rf "$TMP_ZIP" "$TMP_EXTRACT"

echo "[3/3] Done! Extension folder: ${TARGET_DIR}"
echo ""
echo "Next steps in Chrome / Edge / Brave / Chromium:"
echo "  1. Open chrome://extensions (or edge://extensions)"
echo "  2. Enable 'Developer mode'"
echo "  3. First install: click 'Load unpacked' -> choose ${TARGET_DIR}"
echo "  4. Updating: click the Reload icon on the VIE-Translate card!"
