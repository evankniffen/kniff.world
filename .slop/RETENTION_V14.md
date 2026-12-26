# YouTube Shorts narrative and metadata — V14 editorial research

Research date: 2026-12-26 (America/Chicago). Goal: a more standalone, coherent
Short from each authorized source, not just a longer extract or a larger
batch. The score measures editorial evidence in transcript cues, **not**
predicted views, revenue, or an observed retention curve.

## Recent successful Shorts: public evidence

The selection below spans explanation, gaming, challenge/comedy, and an
interview-like human story. These are dated third-party reporting snapshots
of public YouTube view counts. They are examples, not a representative
sample, not private creator analytics, and not proof that a particular
editing technique caused the observed views. We examined the published
descriptions of the moments; no video/audio was downloaded, no protected
footage, captions, titles, artwork or music were re-used, and frame-level
cut timing was not measured.

| Example and reported snapshot | Observable story pattern in the report | Transferable editorial hypothesis |
| --- | --- | --- |
| Zack D. Films, airplane cabin ashtray explanation: about 11M views on December 24, 2026 ([daily chart](https://trari.com/en/chart/2026-12-25/), [story](https://trari.com/en/story/zackdfilms-82772/)) | An apparent contradiction invites a specific question; the example of a waste-bin fire explains the safety rationale. | Keep the question **and** the actual explanation; no misleading question followed by unrelated narration. |
| Wallibear, Minecraft seasonal color challenge: about 22M views on December 25, 2026 ([daily chart](https://trari.com/en/chart/2026-12-26/), [story](https://trari.com/en/story/wallibear-84060/)) | The rule and short deadline make the stakes clear; an unexpected color choice and visible escape resolve that mini-challenge. | Optimize around an identifiable challenge and its result, not an arbitrary deadline near the end of the segment. |
| Colin Amazing, mini-basketball trick shots: about 15M views on December 25, 2026 ([daily chart](https://trari.com/en/chart/2026-12-26/), [story](https://trari.com/en/story/colinamazing-79335/)) | A sequence of small attempts and surprising catches/payoffs makes the premise visually understandable. | Complete numbered sequences or select independently meaningful completed moments; do not promise three tips and deliver one. |
| BoltMotivation's Beast Games recap: about 1.4M views in nine hours as reported on December 23, 2026 ([story](https://trari.com/en/story/boltmotivationyt-79805/)) | Clear background, uncertain teamwork stakes, decision and reaction/reveal, giving the outcome emotional context. | Preserve the named topic or speaker's established premise and the decisive response; permission to reuse a particular show is a separate issue. |

Public Shorts view counts are especially unsuitable as a stand-in for retention:
[YouTube's announcement](https://support.google.com/youtube/thread/333869549)
explains that from March 31, 2025 starts and replays count without a minimum
watch duration; the engaged-view metric remains distinct. The chart counts
are rounded public snapshots from a third-party source, not engaged views
or an audit of their creators' revenue.

## Official guidance and what SLOP implements

- [YouTube's January 28, 2025 Shorts discussion with Jenny Hoyos and Shorts
  product lead Todd Sherman](https://blog.youtube/creator-and-artist-stories/youtube-shorts-deep-dive/)
  emphasizes grabbing attention almost immediately and satisfying the viewer
  within a short narrative. The V14 hook axis checks whether a meaningful
  subject occurs in the first short spoken phrase; delayed premises are
  reviewed rather than ranked as ready. We don't add synthetic sensational
  hooks or cut a word to force a one-second opening.
- [YouTube Shorts search and discovery
  help](https://support.google.com/youtube/answer/11914225) describes viewer
  choice, watch duration, percentage viewed and satisfaction as ranking
  inputs, with topic interest, competition, and audience context also
  affecting distribution. The selector preserves complete speech, requires
  evidence of a setup's promised outcome, penalizes trailing material after
  an outcome, and deduplicates heavily overlapping clips. There is no
  universal ideal duration or viral score.
- [YouTube title guidance](https://support.google.com/youtube/answer/12340300)
  favors accurate, succinct titles, and [description
  guidance](https://support.google.com/youtube/answer/12948449) emphasizes
  meaningful words and distinct descriptions. V14 uses a compact exact
  complete source sentence or a clearly flagged topic label. Questions earn
  the title only with a relevant response. Descriptions use contiguous
  source text, not detached sentences that might omit a contradictory
  middle line. Hashtags are drawn from relevant source terms and kept to a
  small set, with disclosure preserved.
- [YouTube's content analytics
  guide](https://support.google.com/youtube/answer/12220281) distinguishes
  engaged views, stayed-to-watch rate and watch-time measurements. Use these
  for channel-specific before/after comparisons with the same type of
  authorized source, similar clip duration, similar publication age and
  comparable audience. Public views and likes alone can't establish
  viewer retention or monetization outcomes. Avoid comparing tiny samples.

## Implemented guardrails

- Shorts-only narrative evidence gates: a question plus unrelated discussion
  doesn't count as an answer; a future promise, incomplete numbered list,
  delayed premise, or story without evidenced outcome is flagged for review.
  If the adjacent sentence contains a self-contained independent fact,
  that independent fact may still qualify. More Clips does not present an
  unresolved premise as ranked-ready.
- Exact existing cue/word-boundary alignment, gap/punctuation rules,
  continuation protection, overlap suppression, existing five signal keys,
  and unscored manual-review fallback remain in place. Other platform
  profiles retain their existing copy and selection behavior.
- Bound work: per-unit story evidence computed once; after a rankable
  candidate exists, provably ineligible starts/endpoints are skipped
  before constructing their full score/copy; prune candidate variants by
  time bin once per start rather than once per variant for the Shorts
  profile. Work is still bounded by endpoint and unit limits. This is
  selector optimization, not an encoder/transcription benchmark.
- No API keys, services, or paid dependencies added. No direct publication
  action. Inputs must be owned/authorized for the intended commercial use.

## Validation and limitations

Deterministic adversarial fixtures, entirely invented (see
`test/retention_v14.py`):

| Fixture | V13 baseline | V14 |
| --- | --- | --- |
| Racing tire-pressure question followed by unrelated concert fact | Ranked joined clip, 89 | Independent concert fact only, 82 |
| Future espresso reveal without the promised result | Ranked joined clip, 86 | Independent factual sentence only, 82 |
| Three promised bread mistakes, only one given | Ranked first numbered item, 76 | Unscored/review-required item only |
| Meaningful subject delayed until after vague opening | Ranked combined clip, 84 | Self-contained battery result only, 82 |

A real, topic-related question/answer, complete three-item list and
resolved espresso-machine anecdote remain eligible; boundary, duplicate,
visual-only fallback, existing platform behavior, and disclosure assertions
also pass. Existing narrative (10), highlight (13), editorial and focused
trim checks passed; focused V14 tests (6) passed.

The comparative selector benchmark can be repeated by saving V13
`highlights.py` in an external directory and running from `slop_web`:
`python test/retention_v14.py --baseline /path/to/v13/runner`.
The fixture uses 5,600 timed mock cues spanning 28,000 seconds (almost eight
hours), including intros, answers, continuations and outro language;
the median of three timed calls is measured after import. Repeated templates
are intentionally deduplicated. In the final measured comparison, V13 took 1.134 seconds and V14 took
0.620 seconds: about 45% lower selector wall time on this synthetic fixture.
Both versions retain the same rank-91 selected clip in the test.
Real ASR, visual detection, network access and
video encoding are outside that benchmark.

This is still lexical English-language evidence, not semantic comprehension:
it may miss a visual-only payoff, a valid answer with different vocabulary,
a rhetorical question, a complex multi-speaker exchange or a list contained
within one coarse caption cue. ASR may mishear a word or infer punctuation;
we preserve timed boundaries instead of manufacturing sub-cue cuts.
Review-only fallback is deliberate, and human review remains necessary
before posting. A future evaluation should use anonymized own-channel
analytics, tagged by editor version and source family, not train on or
imitate copyrighted clips.
