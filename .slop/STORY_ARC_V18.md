# V18 sustained story selection

## Observations and design choices (26 December 2026)

- YouTube's creator discussion with Jenny Hoyos and Shorts product lead Todd Sherman emphasizes the opening hook and self-contained short stories: https://blog.youtube/creator-and-artist-stories/youtube-shorts-deep-dive/
- Public channel metadata from Digital Creators' Jeff Arcuri listing, dated December 25, 2026, includes "Home security" (68 seconds; 1.07M views), "Turtleneck" (126 seconds; 1.06M), "Rats" (139 seconds; 1.44M), and "Alexa" (136 seconds; 5.39M). https://digitalcreators.jp/en/channel/en/UCpbWmV3trWP4kqbNawlXIcQ/videos/
- This is a small, nonrepresentative observational sample of comedy videos: their public metadata shows that sustained comedy can attract substantial views. It does NOT demonstrate the ideal duration, analyze these videos frame-by-frame, establish a causal formula, or expose private retention curves. The examples were not downloaded, reconstructed or copied.
- YouTube supports vertical/square Shorts up to three minutes, but any over-one-minute Short with an active copyright claim is blocked worldwide and not eligible for monetization. https://support.google.com/youtube/answer/15424877
- Validate with your *own* actual YouTube analytics: engaged viewing and percentage who stayed to watch, alongside average view duration and percentage viewed. https://support.google.com/youtube/answer/12220281

## Algorithmic changes

Default 90-second cap, natural preferred duration approximately 75 seconds; no artificial padding, unrelated cuts or invented words. Build timed sentence, reaction and content events, break on hard topic changes and long unexplained gaps, require opening comprehension and safe closure, and score diverse comic/informational beats across a continuous interval. Prefer multiple genuine payoff candidates, retaining reactions and related tags. Use prefix sums, binary searches, bounded endpoint exploration, and bounded candidate bins rather than evaluating every possible sentence pair. Exact timeline is relative to clip start. All scores are editorial heuristics, not odds of virality or proof of humor. If no safe sustained story is found, a clearly flagged short fallback is preferred over a padded clip. Existing explicit short and sequential cuts and commercial factual lane remain.

## Reproducible validation

Run `python test/story_arc_v18.py` for synthetic, original authored source tests: complete multi-payoff story, dry banter without reaction captions, two distinct arcs, informative story, disconnected padding rejection, interval boundaries and 84-minute transcript throughput. On this executor, the V17 selector returned 19.90 and 11.18 seconds for the long-story fixture; V18 returned one 72.54-second clip, with four detected comic cues and two content cues. One measured 84-minute synthetic transcript selection took 0.839 seconds, excluding source download, transcription, frame inspection and encoding. Test data are not human-labelled and the repeated-story benchmark deliberately deduplicates near-identical candidates. Run `python test/story_arc_render_v18.py` for actual FFmpeg export verification with an original caption fixture. Run `bash test/all.sh` for the complete regression suite.

No paid model or new runtime dependencies. The duration default can produce larger files and longer encodes. The original media stays local, and existing review-copy quota and explicit publish safeguards remain. Actual viewer performance and specific footage must be tested on owned or commercially authorized material.
