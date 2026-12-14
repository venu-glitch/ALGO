#!/usr/bin/env bash
set -euo pipefail

# Converts apps/extension/dist-safari into an iOS + macOS Safari Web Extension Xcode project.
# Run on macOS with Xcode installed:
#   bash apps/extension/scripts/convert-safari-xcode.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
EXT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
SAFARI_DIST="$EXT_DIR/dist-safari"
OUT_DIR="${1:-$EXT_DIR/safari-xcode}"

if [[ ! -f "$SAFARI_DIST/manifest.json" ]]; then
  echo "Building extension targets first..."
  (cd "$EXT_DIR" && pnpm build)
fi

if ! command -v xcrun >/dev/null 2>&1; then
  echo "Error: xcrun (macOS + Xcode) is required to generate the iOS/macOS Safari .xcodeproj."
  echo "The Safari-ready Web Extension bundle is already built at: $SAFARI_DIST"
  exit 1
fi

xcrun safari-web-extension-converter "$SAFARI_DIST" \
  --project-location "$OUT_DIR" \
  --app-name "ALGO Safari" \
  --bundle-identifier "com.algo.yourfeed.safari" \
  --swift \
  --no-open \
  --force

echo "Generated iOS + macOS Safari Xcode project at: $OUT_DIR"
echo "Open in Xcode, pick your Apple Team signing certificate, and run on iPhone Simulator or device."
