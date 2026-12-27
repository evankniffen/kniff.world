#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
node --test test/security.mjs test/commerce.mjs test/earn.mjs test/youtube_metadata.mjs test/storage_lifecycle.mjs test/storage_race.mjs test/draft_library.mjs test/earn_workflow.mjs
node test/ui.mjs
python test/renderer_recovery.py
python test/draft_preview.py
python test/highlights.py
python test/narrative.py
python test/editorial.py
python test/retention_v14.py
python test/comedy_v15.py
python test/story_arc_v18.py
python test/context_v19.py
python test/adaptive_v20.py
python test/sketches_v21.py
python test/segment_context_v22.py
python test/segment_render_v22.py
python test/discovery_v16.py
python test/comedy_render_v15.py
python test/story_arc_render_v18.py
python test/source_cache.py
python test/transcript_store.py
python test/dynamic_framing.py
python test/render_perf_v14.py
python test/url_import.py
python test/review_copy.py
python test/review_budget.py
python test/update_windows.py
python test/launcher.py
bash test/e2e.sh
