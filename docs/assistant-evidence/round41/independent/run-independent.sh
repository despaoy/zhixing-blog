#!/usr/bin/env bash
# Usage: CHROMIUM_PATH=/path/to/chrome ./run-independent.sh /absolute/checkout /output/directory
# Requires Node >=20, available playwright module, pdftotext, Chromium, and loopback permission.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
export REVIEW_REPO="$(cd "${1:?path to candidate checkout}" && pwd)"
mkdir -p "${2:?output directory}"
export REVIEW_OUTPUT="$(cd "$2" && pwd)"
node "$HERE/independent-model.cjs" "$REVIEW_REPO/dist/note-links.js" > "$REVIEW_OUTPUT/model.json"
node --test "$HERE/independent-browser.cjs" | tee "$REVIEW_OUTPUT/browser.log"
