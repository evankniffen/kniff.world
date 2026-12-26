# V14 Shorts render engine — verified local changes

## Visual editing and speed

- V14 keeps the evidence-driven adaptive planner. It still chooses speaker crop only when visible subjects fit, preserves source context when uncertain, and shows an observed corner face as a separate detail **alongside** the full source (not a made-up speaker). No new shots are fabricated.
- Shorts adaptive context compositions use a deliberate dark graphite matte instead of a moving, full-resolution blurred duplicate. The source panels retain the same dimensions and positions, and speaker/portrait modes remain full-size. It preserves screen text, HUD and edge details rather than enlarging and cropping them away. Explicit **Fit with blur**, other platform profiles, and the existing HDR-safe visual path retain their existing blur treatment. The matte is an editorial choice, not a platform rule.
- For streams reporting compatible nominal and average rates of 40fps or higher, normalize to the existing 30fps delivery rate **before** expensive portrait scaling/composition. Avoid enlarging approximately twice as many frames only to discard them. Unknown, low-rate or mismatched-rate streams retain normal conversion. This does not skip source decoding.
- Cache video probe metadata by file path, size and nanosecond modification time (bounded to eight entries). Adaptive face-sampling exports a grayscale plane directly rather than three RGB channels just to reconvert them to gray. Scene-cut timestamps continue to be computed at source frame timing. This lowers raw sampled-frame storage, not a claim about measured face-detection performance.
- Native Shorts captions group actual timed words into short balanced phrases across artificial ASR chunk boundaries, without joining across meaningful pauses or finished sentences. Conservative glyph-width wrapping, safe margins, a maximum of two lines, active-word contrast, and non-overlapping ASS events reduce caption flicker, UI collisions and stacked text. No fabricated word times. Coarse source cues remain block captions. Malformed overlapping cues are shortened at the next card's actual start; exact source transcript remains available in SRT.
- Adaptive encoding errors retry once with the prior whole-context blur composition (and late frame-rate conversion). Other high-rate crop modes retry without early frame-rate conversion. Cancellation and timeout exceptions still propagate. Retained audio remains AAC; output remains 1080×1920 H.264/yuv420p, 30fps.

## A/B benchmark

Immediately before editing, an isolated copy of V13 `clipper.py` and its accompanying modules was saved. Then `test/render_perf_v14.py` compared V13 and V14 composition on the **same** deterministic, original 6-second 960×540 moving patterns at 30 and 60 fps, with three planned modes (speaker, facecam + context, full context), fixed native Shorts profile/word timings, source noise audio, and identical output encoding settings. Each version ran three timed encodes per source with alternating run order; validation and source generation were outside the timed interval. A no-download fixture and fixed shot plan isolate rendering cost from transcription, source retrieval and detector variance.

Host: Intel Xeon Platinum 8573C, nine exposed logical CPUs, Python 3.12.16 and FFmpeg 7.1.6; no GPUs used. V13 and V14 use the existing capped FFmpeg thread settings.

| Input rate | V13 wall seconds (3 trials) | V14 wall seconds (3 trials) | Median V13 | Median V14 | Reduction |
|---|---:|---:|---:|---:|---:|
| 30 fps | 2.859, 3.006, 2.708 | 2.109, 2.328, 2.446 | 2.859 s | 2.328 s | 18.6% |
| 60 fps | 3.162, 3.307, 3.924 | 2.390, 2.259, 2.869 | 3.307 s | 2.390 s | 27.7% |

All 12 comparison outputs fully decoded, retained source audio and motion, reproduced both source-edge markers in context layouts, and contained exactly 180 video frames at 1080×1920 and 30fps. Audio/video duration difference stayed within 50 ms. Median file sizes were about 2.75 MB vs 2.35 MB at 30 fps and 2.80 MB vs 2.39 MB at 60 fps. Same codec/preset/CRF; matte has fewer unnecessary animated background pixels, so lower file size does not establish superior image quality. These are measured local composition improvements, not a promise for all sources, devices, or end-to-end job throughput. Final caption-width tightening and failure-only retries happened after the timed run and are covered by separate validation.

## Validation and reproduction

```bash
cd slop_web
python test/render_perf_v14.py -v
python test/dynamic_framing.py -v
python test/highlights.py -v
# Optional A/B using an authorized pre-V14 source checkout:
SLOP_BASELINE_RUNNER=/path/to/v13/runner python test/render_perf_v14.py -v
```

Regression tests cover real encoded frames and source content markers, full output decode, CFR/frame count, A/V duration, real scene boundaries, controlled visual switches, moving crop, cancellation/fallback, preserved profile behavior, actual subtitle-pixel bounds, caption group balance and overlapping cue handling. Detector coordinates in controlled fixtures are test doubles; the tests do not claim face detection accuracy on real subjects. The visual changes were not validated on a published channel or a real audience. Actual retention, profit, and revenue effects must be measured via posted authorized content; the benchmark establishes a rendering speed improvement only.

### Review-transfer optimization and persistent transcript reuse

A separate 8-second, 1080×1920, 30fps synthetic moving-pattern clip (10,577,297
bytes, AAC audio) was encoded once and passed to the old and new review-copy
functions with the same storage budgets. This is a one-trial comparison, not
a median or a total network transfer benchmark. At a 12 MiB budget, V13's 7
MiB internal hard cap triggered re-encoding (9.323 s, 6,343,717 bytes);
V14 returned the same original file essentially immediately. The larger copy
can take longer to upload over a slow connection, but avoids another
generation of video/audio compression. At a 1 MiB budget, V13 took 3.783 s
and V14 2.211 s (41.6% less wall time), with both files under 1 MiB at
720×1280 and verified video duration and audio. These fixtures do not measure
subjective perceptual quality or Internet transfer time.

A bounded cached transcript test reloaded 10,000 actual-timed synthetic cue
groups from disk in approximately 0.10–0.13 s without invoking a speech model.
The URL round-trip regression also re-cut the same verified source with a new
API instance and an ASR invocation configured to fail: the re-cut completed
through the saved transcript. Real ASR speed for a first-ever source was not
benchmarked. Job timings are now reported for real acquisition, transcription,
selection, render and review-upload stages.
