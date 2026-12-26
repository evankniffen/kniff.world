#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
node --test test/security.mjs test/commerce.mjs
node test/ui.mjs
python test/renderer_recovery.py
bash test/e2e.sh
