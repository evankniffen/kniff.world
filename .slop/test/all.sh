#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
node --test test/security.mjs test/commerce.mjs
node test/ui.mjs
python test/renderer_recovery.py
python test/highlights.py
python test/url_import.py
python test/review_copy.py
python test/update_windows.py
python test/launcher.py
bash test/e2e.sh
