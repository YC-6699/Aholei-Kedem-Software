#!/bin/sh
# Rebuilds the reader page (ui/public/index.html) from the original program and the patches.
set -e
cd "$(dirname "$0")"
python3 tools/patch.py app.js /tmp/ok-app2.js
node --check /tmp/ok-app2.js
python3 tools/build.py orig.html /tmp/ok-app2.js ../ui/public/index.html
echo "ui/public/index.html rebuilt"
