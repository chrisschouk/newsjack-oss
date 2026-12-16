#!/bin/bash
set -euo pipefail
VERSION=$(grep '"version"' manifest.json | head -1 | sed 's/.*"\([0-9][0-9.]*\)".*/\1/')
OUTPUT="newsjack-extension-v${VERSION}.zip"
echo "Building NewsJack extension v${VERSION}..."
cd dist
zip -r "../${OUTPUT}" . \
  -x "*.map" \
  -x "*.ts" \
  -x "*.tsx"
cd ..
echo "Built: ${OUTPUT}"
echo "Size: $(du -h "${OUTPUT}" | cut -f1)"
