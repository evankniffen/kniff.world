# Private SLOP workspace

An isolated, no-dependency Cloudflare Worker application intended for `https://kniff.world/slop`. All records and media are server-side. This folder is not a GitHub Pages application; **do not copy the UI to the static site or embed a gate password in JavaScript**. No existing site content, links, theme, or navigation need to change.

## V22: full segment continuity and multiple comic beats

- Comedy & context quick creation defaults to a 180-second maximum, not a fixed duration. A natural full sketch can be shorter. The extra time is for preceding prompts, successive jokes, reactions, callbacks and final resolution, not padding.
- The segment continuity pass uses topic boundaries, connected cue vocabulary, question/response turns, explicit source returns, closing statements and V21 visual islands. Known complete regions must fit entirely: an overlength detected bit is skipped in favor of another independent candidate. With no reliable segment boundary, the ranked review fallback explicitly flags the ending as unverified.
- Explicit staged signoffs such as "that was our fake commercial" do not terminate a performance with a later detected return. Distinct source reaction cues and previous detected comic/content beats are re-timed to the complete excerpt. No claim that every reaction represents a joke or guarantees audience retention.
- Focused re-cut searches up to 180 seconds before and after the original clip, retaining its selected moment. New editorial jobs and explicit editorial retries require renderer V22. Install `SLOP_Update_22.cmd` once; prior drafts, publications and account links remain intact.
- The original synthetic fixtures recover a 144-second story with seven distinct reaction/comic cues, a 139-second staged commercial with a false sign-off and final follow-ups, and reject partial excerpts from a known overlength story. These are structural tests, not audience data.

## V21: complete sketches and edited comedy inserts

- Comedy & context first identifies self-contained performances, parody advertisements, character bits and edited cutaways before ordinary dialogue highlights. The transcript is inspected for introductions, performance turns, closing lines and return-to-host cues. The optional bounded keyframe pass looks for an A→B→A change in the source video's actual visual style.
- Prefer the full contiguous insert with the preceding setup when supported, the sketch itself, and a clean ending. A complete short sketch may be shorter than the dialogue target; the selected maximum duration still applies. Ordinary paid sponsor cues are not treated as verified parody. Style-only or ambiguous candidates are flagged for review.
- Preserve the original shot composition and color grade for recognized edited sketches, rather than forcing aggressive face crops or extra saturation. Existing timed captions, source audio setting, source-rights checks and review before publishing remain.
- Install `SLOP_Update_21.cmd` once. New editorial jobs and explicit editorial retries require V21; existing drafts, publication history and already queued V20 jobs remain compatible. No new paid services or model downloads.
- Regression tests recover a complete parody inside a 45-minute synthetic mixed transcript and a real 50-second style-change insert from generated test footage, including its captioned vertical render. The sparse, time-bounded visual scan is an editorial signal, not a guarantee of humor or exhaustive sketch recognition.

## V20: recall-first adaptive review candidates

- Comedy & context first searches the whole source for strong, sustained sequences. If it cannot confidently label enough jokes, it automatically fills the remaining requested slots with ranked, contiguous context-rich passages. Strong clips stay first in selection priority; weaker candidates are clearly flagged for review, not claimed as viral or confirmed comedy.
- Prefer ~60–120-second passages, complete sentence and pause edges, preceding questions/scenes, and natural endings. Sparse punctuation can fall back to whole timed-cue boundaries (sentence edges explicitly unverified). Do not split a timed caption, exceed the selected duration, duplicate overlapping passages, or cross explicit segment changes. Truly transcript-free material gets unscored visual previews.
- Install `SLOP_Update_20.cmd` once. The owner’s failed URL job with the exact V19 false-negative error and no existing outputs is automatically requeued when a compatible renderer connects; other failed jobs and existing local masters remain untouched. Standard retry also upgrades older editorial jobs.
- Original 45-minute regression fixtures generated 8 nonoverlapping 84.6-second drafts without punctuation and 10 with punctuation, all 10 retaining the setup in the clean fixture. These tests measure selection and boundaries, not actual viewer reaction or virality.

## V19: context-first comedy, focused re-cuts and workspace reset

- Quick link-to-Shorts uses **Comedy & context** (120-second max, editable to 90/150/180; up to five) by default. Long comedy candidates require at least two distinct supported structural, reaction or corroborating audible beats and a complete opening/ending. Preceding questions, prompts and connected dialogue are traced backward; incomplete ASR clauses may occur inside a story but not at its boundaries. If evidence is insufficient it returns no forced joke; choose Balanced stories for substantive material. Acoustic variation is not a laughter classifier and structural-only candidates are flagged for review.
- Focused re-cut searches up to 90 seconds earlier and 25 later, with the selected moment inside the new interval. No previous files are overwritten.
- The create panel shows current renderer readiness, quick selection mode, duration and count, and focused link → generation → review progress. Download `SLOP_Update_19.cmd` once on the existing Windows renderer. New editorial jobs require V19; old drafts and publication history are otherwise compatible.
- **Drafts → Clear cloud drafts** is an explicit, irreversible, owner-only reset for the current workspace: deletes all cloud assets (including originals/sole copies), generated draft/job records and unsent manual post drafts, clears dependent cloud media links, and pauses automatic inbox processing. Local files, other partner workspaces, publication receipts, account links, campaign/UGC/affiliate/ledger records remain. Active external sends block the reset; historical uncertain receipts are preserved.
- The original context regression includes a 12-second host prompt preceding the comic bit, a non-comedic source, dry dialogue, unrelated topic transitions, exact focused re-cut and an 84-minute transcript benchmark. These tests evaluate technical structure, not actual comedic appeal or viewer retention. No new paid dependencies or model downloads.

## V18: sustained story clips, optimized for YouTube Shorts

- **Quick source** now uses a 90-second ceiling; Best moments/Highlights prefers coherent 60–90-second clips, typically around 75 seconds, rather than isolated punchlines. Longer explicit caps (up to the platform limit) are supported. Explicit short and sequential requests retain their prior behavior.
- A bounded, transcript-aware selector ranks contiguous setup, distinct comic and informational beats, contextual progression, and a resolved ending. It does not reorder source speech or invent jokes. Actual reaction evidence is used when available; transcript-only comic cues are heuristic. If a long source has no defensible sustained arc, a single shorter fallback is explicitly flagged for review. When no transcript is available, visual-only selections are review-required.
- Review includes jump-to-beat markers and expanded context on re-cut. Subject-aware adaptive framing allows up to eight evidence-driven shots on longer clips; the existing caption, factual metadata, duplicate, source-rights and review/publish checks remain.
- Run `SLOP_Update_18.cmd` from the private dashboard once on the local renderer PC. Ordinary legacy drafts remain available; new long/editorial jobs require renderer V18. Existing finished clips are not overwritten. Old custom duration presets remain as configured.
- YouTube permits up to three-minute vertical/square Shorts; over-one-minute Shorts with active copyright claims are blocked. V18 does not add music. Verify rights to all retained source audio. See [STORY_ARC_V18.md](STORY_ARC_V18.md) for research, validation and limits.

## V17: draft library and paid-work pipeline

- **Drafts** is a private, searchable and paginated catalog of generated video inventory, including cloud-ready, local, archived and unavailable media. Generated and saved title/caption are retained independently of review-cache eviction; new V17 outputs and individually restored clips include bounded authenticated JPEG previews. Some older drafts have no thumbnail.
- The review cache has a 96 MiB per-workspace and 288 MiB shared application limit (16 MiB per asset and 200 slots per workspace). Entire high-resolution exports stay on the renderer. Catalog entries refer to those masters rather than claiming unlimited free video storage. A connected V17 renderer, matching local export manifest/fingerprint and safe available cache space are required for selected restoration. Sole copies, unfinished/unpublished media and uncertain upload attempts cannot be evicted to make room. Existing workspace record limit (1,000 total records) remains. Back up local exports and do not delete them merely to recover disk space.
- **Drafts → Publish** offers exact selected restoration, editing of saved title/description and explicit review, plus publication receipts. Saving copy is not upload approval. Verified receipt history remains separate; archived media may still show its provider link. No automatic publishing.
- **Earn** presents researched offers dated December 26, 2026, distinguishes approved-post fixed fees from qualified-view CPM, and stores individual leads with evidence-based self-reported status. Saved prospects do not grant access or authorize source use. The comparison API accepts explicit fees, direct costs, production minutes, qualified views and caps; it is scenario-only. See `EARN_V17.md` for source links and assumptions.
- **Campaign publishing** requires a current active same-workspace campaign with source rights, a documented preapproval rule, explicit paid promotion, and (when required) the actual draft-preapproval reference. Legacy private upload cannot bypass campaign review. The reference is self-reported evidence, not provider verification. Drafts can be exported for actual sponsor review before posting. UGC contracted fee, collected cash, refunds, pending receipts, due dates and acceptance are distinct.
- Download and run `SLOP_Update_17.cmd` in the private dashboard for thumbnails and individual restoration. The existing V16 editorial engine is retained, and ordinary V16 renderer jobs remain compatible. No new dependencies, purchased services, database migration, or automatic external enrollment.

## V4: commerce and monetization workspace

SLOP now has an integrated commerce catalog, product creative pipeline, affiliate program tracking, UGC deal workflow and a reconciled cash ledger. It makes production and bookkeeping easier, but does not create sales, approve affiliate accounts, invent earnings or automatically enroll in programs.

### Affiliate / product workflow

1. In **Commerce → Products**, add a real product, recorded listing price, official URL, at least two distinct verified facts (one per line, 160 characters each), evidence for the facts, documented commercial-use rights, and an optional authorized photo from the Media library. Mark it **Ready** only after review.
2. Add an affiliate offer linked to that product. Record the actual program, approved URL or platform product tag, terms, approval evidence, expiry date and commission terms. **Approved** is your record of a genuine approval, not a provider-side verification. Leave unapproved offers as Prospect.
3. **Make promo** produces a queued vertical MP4 or carousel using only the confirmed facts and optionally the original/authorized photo. Choose Feature overview, Quick explainer or Buying checklist; the renderer adds a clear relationship disclosure. **Batch promos** creates one promo for each of up to eight distinct approved products. It rejects expired/unapproved offers, missing rights or unsupported facts, and replayed batch requests don't create duplicate jobs.
4. Local exports include `commerce_package.json` with the exact affiliate URL, platform tag (if applicable), original caption, disclosure and product/offer/deal IDs, plus the video or slide files. Local outputs require review; no automatic public posting or tag application. Use **Draft post** from rendered outputs to carry attribution, caption and disclosure into the Posts workspace. For authorized recorded promotional footage, choose the related approved affiliate offer or booked UGC deal in a clip job/batch.
5. Record official post metrics with source and reporting date. Copy affiliate links verbatim; SLOP does not create redirects, rewrite tracking parameters, manufacture engagement or pretend to receive first-hand product experiences. Use official product tagging in the applicable social platform itself.

### Bulk catalog import

Commerce → Import catalog → CSV template. Take actual merchant/program records you are authorized to use and normalize them into the published template (no automatic external scraping). Required keys:

```csv
catalog_key,product_name,offer_key,offer_name,program
```

Use stable, merchant/program-namespaced keys to avoid collisions. Optional columns include brand, category, product URL, price in USD cents, multiline verified facts (CSV-quoted), evidence, rights, product status, exact affiliate URL or tag, terms, approval reference, offer status/expiry, commission type (Percent or Fixed), commission basis points, commissionable order value and fixed payout in cents. Each import accepts up to 100 catalog rows. Imported products default to Research and offers to Prospect. Existing keys are skipped rather than overwriting reviewed records. Product photos are uploaded separately and attached in the catalog.

### UGC deals and clipping campaigns

Use **UGC deals** to save leads, brand contact references, agreement, relationship (Paid / Gifted / Other), fee, usage scope, license expiration, delivery deadline, included revisions and actual booked deliverables. A paid booked deal requires a positive agreed fee plus agreement/rights evidence and due date.

- **Pitch draft** creates a truthful unsent outreach draft for a prospect. No contact harvesting or mass sending.
- **Plan** creates the contracted count of deliverables for a selected format (video, raw footage, photo, carousel, script or other), without duplicating an existing checklist.
- **Brief** exports the agreed scope, verified product information and filming/review checklist. **Invoice draft** exports a text draft with the agreed total and placeholders for payment terms, deposits, invoice number and applicable tax. It does not send an invoice or collect funds.
- Link an output job or media item to a deliverable and track review/revision/acceptance. Record confirmation evidence before marking accepted/delivered.
- Booked fees and paid-stage labels are not cash receipts; use **Record cash** only when you have the actual statement/receipt. Campaigns show an illustrative estimate for approved per-post or CPM records, never a guaranteed payout.

### Profit / reconciled cash ledger

Revenue shows settled income, settled expenses/refunds, net settled cash and pending income separately. The net number is only the cash records entered (not tax-accounting profit, and not net of missing costs). Log verified costs including product samples, tools, subscriptions and campaign expenses. Reversed transactions are excluded; record a separate Refund only when a separate cash clawback actually occurred, to avoid double-counting.

Each offer shows commission per eligible conversion, recorded clicks/orders, attributed actual net cash and an optional **scenario** net per 1,000 views. Percentage offers use a user-supplied commissionable order value and commission basis points. The scenario formula is 1,000 × assumed CTR × assumed click-to-order conversion × commission − assumed costs per 1,000 views. Assumptions are not measurements; unknown scenarios show no estimate. The actual amounts are sourced only from your ledger. Post-linked records inherit consistent attribution. A settled entry requires an actual receipt/transaction reference.

Use Revenue → Import statement to reconcile normalized official CSV data:

```csv
network,transaction_id,date,amount_cents,status,direction,affiliate_id,ugc_id,post_id,reference
```

Required: network, transaction ID, YYYY-MM-DD date, integer nonnegative USD cents, status (Pending / Settled / Reversed), direction (Income / Expense / Refund). Optional: name, product/affiliate/UGC/post/campaign IDs, reference, notes. Find product/offer IDs with Copy ID in Commerce. Lowercased network plus transaction ID determines a stable per-workspace record: importing a later official status replaces that record rather than counting a second payout. Duplicate IDs in one file are rejected. Confirm data before import; 1–100 rows each. Existing manual ledger entries remain valid with Income as their default direction. Export ledger CSV for bookkeeping. Import does not contact a provider, and non-USD reports must be reconciled separately before entering dollar figures.

Disclosure/rights: commercial slides and clips carry a clear in-creative disclosure; creator must review and use any required platform disclosure controls. Do not claim personal use unless genuine; verify all claims and commercial-use rights. See the FTC influencer guidance at https://www.ftc.gov/node/60343. SLOP cannot independently verify licenses, claims, or approval of external offers. No automated TikTok Shop enrollment, provider statement sync, sales checkout, creator payout, product tagging, mass outreach or public publishing was added. Those require official supported integrations and account permissions. All commerce records remain within the signed-in partner's private workspace.

V4 needs the latest Worker and renderer code together. The existing record table stores new typed records; no destructive database migration. Run the existing schema command as usual. Product photo/real MP4 rendering, cash calculations, batch idempotency, catalog imports, attribution isolation and UGC plans are covered by local tests.

## V5: speech-first editorial clipping (free / local)

- **Highlights** now ranks complete, distinct speech passages, not simply fixed-length windows. It favors substantive openings, setup/payoff, complete endings and speech coverage; penalizes intros, filler, context-dependent openings and long dead air; and suppresses repeated topics and overlapping clips. The selected length is a maximum target, so a clean shorter ending is preferred to padding. Sequential mode still uses fixed windows. No meaningful transcript means sequential unscored output, not a claimed "viral" clip. Very short (up to 8-second) edits are fixed-length.
- Real Whisper word timestamps drive active-word captions. Existing supplied SRT files keep readable block captions without fabricated word accuracy. Titles and suggested descriptions come from the selected transcript, not invented quotes. Outputs record the explainable **editorial** score (not a prediction of audience views), selection reasons, framing method and local publishing CSV.
- **Smart reframe** uses an optional local OpenCV frontal-face detector with bounded frame sampling and a stable crop. It keeps the full shot with blur when face evidence is weak, multiple speakers do not fit a vertical crop, a subject moves substantially, or the optional package is unavailable. It is not live speaker diarization or guaranteed face detection. Install with `python -m pip install -r requirements-smart.txt` (Windows launcher attempts this on startup). No additional paid cloud service or external footage source is used.
- Upgrade the renderer before selecting Smart reframe in the dashboard. Stop your old renderer, copy the updated runner code into the existing runner directory without replacing inbox/, exports/, models/, .venv/ or the local automation marker, and restart with the same device key. The older Fit with blur setting also benefits from the improved highlight and caption engine after upgrade.
- Supports authorized local recordings or approved media already in the workspace. Actual audience performance and the accuracy of transcription, highlight heuristics and face detection depend on the input; review context, captions and permissions before publication.

## V3: reliable automatic production

- Production is the default screen, with real renderer connection status, automatic-inbox preset controls, compact queue counters, status filters, 25-job pagination and live stage/progress. A single workspace load replaces separate resource requests. The production screen polls only while visible, pauses during forms, uses a compact summary and revision check, and does not replace the search input on every update.
- Set your preset under Production → Set up automation, including rights and audio permission. The renderer must explicitly opt in with `python agent.py --allow-dashboard-auto` (or the Windows launcher prompt). Default is disabled; a preset change applies to new inbox files, not all existing files. Disable it at any time to stop new automatic jobs. Local-only rendering remains the default.
- The renderer keeps its own heartbeat during transcription, hashing and encoding. Interrupted leases expire after four minutes and retry up to three times; user cancellation and retry are explicit. A verified existing output is reused; incomplete/corrupt folders are moved aside, not deleted. A local OS lock prevents concurrent renderers sharing an export folder.
- Cloud rendering uploads reserve a stable asset per job/output name, resume missing chunks, reject changed bytes and replay completed receipts safely. Browser upload retries within the same dialog reuse upload reservations. Partial files remain visible in Media rather than being silently deleted. Private provider uploads still require review and are never blindly retried.
- Speech models are kept warm in memory, candidate highlight selection uses indexed cue windows instead of looping across the whole transcript for every candidate, and unchanged source inventories avoid repeated database writes. All processing is bounded by available CPU, disk, file length and provider quotas; no claim of zero latency or universal crash immunity.

**Upgrade:** apply the additive schema to D1 before deploying V3. Update all local renderers to V3 before using the new leases; the previous agent did not send heartbeats and should not keep running. The Windows launcher remembers only your local automation opt-in in `.allow-dashboard-auto`; delete that marker to revoke local permission, or disable automation from the dashboard.

## Scope

- Private, invite-only individual workspaces; the owner can invite, revoke unused invitations, and suspend/reactivate members without reading their private records.
- Shared access code **plus** one-time invitation/personal access keys (64 random hex characters). The short shared code is not sufficient to authenticate. Owner key and access code are server secrets; no production credentials are in source.
- Content library: real private upload, streaming/range preview, download, deletion, file signatures, enforced file/user/global storage quotas.
- CRUD for paid campaigns, partnership notes, social account records, production jobs, publishing plans, manually recorded post URLs/views, and pending/settled/reversed payouts.
- Batch production: local inbox catalog or private cloud sources, 1–12 distinct inputs per request and up to 20 non-overlapping clips per source. Speech-based highlight scoring or sequential selection; configurable trims, 1080×1920 output, center crop / blurred background / fit, three burned caption styles, short title overlays, audio normalization and commercial disclosures. The renderer processes only explicit structured jobs.
- Local speech recognition using the free faster-whisper model, optional source-matching SRT files, caption sidecars, transcript-derived suggested titles and publishing CSVs. Local exports bypass the cloud storage limit. An optional authorized inbox watcher creates production jobs automatically and de-duplicates repeat submissions.
- A revocable local renderer device key and account-isolated catalog. No arbitrary remote commands or filesystem paths are accepted.
- Optional genuine YouTube OAuth and reviewed private batch uploads (up to 10/day per workspace, subject to provider quota). Persistent upload reservations prevent duplicate attempts and block uncertain retries. Google credentials, encryption secret and provider-side registration must be configured before use. Other networks are **tracked profiles**, not live OAuth connections; their product tags, publishing, revenue retrieval and campaign submissions are not implemented.
- No false demo analytics, fake publishing statuses or payments. Scheduling entries are plans only; no public publishing in this version.

## Deployment (one-time, account owner / authorized deployment agent)

GitHub Pages serves static files only. A Cloudflare Worker route on a **proxied** DNS record preserves the current site's origin and intercepts only `kniff.world/slop` and `kniff.world/slop/*`. Use a Cloudflare Free Workers + D1 plan, subject to Cloudflare's hard limits. This implementation uses chunked D1 storage to avoid an R2 billing subscription. The intentionally small caps are 16 MiB per file, 40 MiB per workspace, and 160 MiB reserved media globally; D1 free database limit is 500 MB. Large-volume video hosting is not feasible at these caps; local rendering remains free apart from machine resources.

Do not alter DNS or nameservers without first verifying the existing website and all mail/DNS records, GitHub Pages domain and HTTPS settings. If the domain is not already on Cloudflare, move only after user authorization and an explicit migration plan. Never change the GitHub Pages root or CNAME. If the site is not proxied, the Worker path will not work. Do not activate a paid plan automatically.

From this directory, with Node installed:

```sh
npx wrangler login
npx wrangler d1 create slop-private
# Replace REPLACE_WITH_D1_ID in wrangler.toml locally with the returned database ID.
npx wrangler d1 execute slop-private --remote --file=schema.sql
npx wrangler secret put SLOP_GATE
# Enter the requested shared code interactively, not in a command or source file.
npx wrangler secret put SLOP_OWNER_KEY
# Enter a private, randomly generated 32-byte (64 hex character) owner key.
npx wrangler deploy
```

Generate the owner key from a cryptographically secure generator (e.g. `openssl rand -hex 32`); keep it in your password manager. Wrangler commands may require a one-time account authorization. Use the owner key and shared gate together on `/slop`, then generate partner invites from Access. Do not share the owner key.

Before real users join, verify the homepage and notable public pages are unchanged, both Worker routes resolve over HTTPS, anonymous /slop/api/me and /slop/app.js return 404, and invitations, media access, suspension and rendering work against actual D1. Route matching and Worker limits must be verified in the actual zone. The account credentials, DNS settings and D1 ID are not provided in source. The Worker fails closed when secrets or DB binding are missing. No actual Cloudflare deployment is performed by committing this folder. If upgrading a previous version, rerun the idempotent schema command before deploying the new Worker; it adds new tables and indexes without modifying existing records.

### YouTube (optional)

Create a Google Cloud OAuth web client with redirect URI `https://kniff.world/slop/oauth/google/callback`, enable YouTube Data API v3 and configure consent/verification as Google requires. Set the following Worker **secrets** interactively:

- GOOGLE_CLIENT_ID
- GOOGLE_CLIENT_SECRET
- OAUTH_ENCRYPTION_KEY (separate random 32-byte hex key)

No personal YouTube passwords are collected. Access is OAuth, state + PKCE, and the refresh token is encrypted using AES-GCM with the per-connection ID as additional authenticated data. Private upload requires explicit consent and an audience designation. Disconnect attempts provider-side token revocation. Google OAuth and remote upload need live account testing; approval and quotas apply. Use Google account settings to revoke access if the integration is unavailable.

### Local rendering: one-time setup

Install Python 3.11/3.12 and FFmpeg/ffprobe on the renderer computer (free). On Windows, double-click `runner/start_renderer.cmd` for a virtual environment, dependency install, one-time speech model download and launch. The script prompts for the renderer key; never put the key in Git. If FFmpeg is missing it prints the installation command. On macOS/Linux or for manual setup:

```sh
cd runner
python -m venv .venv
# Activate your venv, then:
python -m pip install -r requirements-captions.txt
python setup_model.py
python agent.py
```

The default CPU-only base speech model uses local files after one download, no API, and no cloud transcription fees. Use `python setup_model.py --model tiny` for a smaller model or choose `small` for potentially better accuracy. Choose a new directory with `--output` and supply `agent.py --model PATH` if switching models. Review speech accuracy. If you already have SRT subtitles, only the lightweight Pillow dependency is needed; install `requirements.txt` and run the agent directly.

In the signed-in dashboard: Production → Connect renderer → Generate key. Keep the process running. Put authorized long recordings in `runner/inbox/`. The dashboard lists only file names, sizes and content fingerprints, not their bytes. The renderer matches the ID to an actual file within the selected inbox and verifies the hash on processing; it never opens a server-supplied filesystem path. Select footage in Batch clips, choose settings and queue. Clips are saved permanently under `runner/exports/<job-id>/<render-id>/`; the dashboard displays the relative location. Each export includes the vertical MP4, timed SRT, ASS, manifest, and publishing CSV (titles, original description, disclosure and start/duration). The default local-only output does not consume D1 media space. Cloud and local mode uploads finished media until quota is reached and explicitly marks remaining output as Local ready. A model failure is not replaced with invented captions. No voice/music is added automatically. Optional matched SRT files should share the input basename. In captions mode Auto speech, a matching SRT takes precedence; Off disables subtitle rendering.

### Fully automatic clipping inbox

Opt in only for a folder whose entire contents are approved for the specified commercial-use rights. Example:

```sh
python agent.py --auto-rights "Owned footage from our production" --auto-count 6 --auto-seconds 35 --auto-retain-audio
```

Omit `--auto-retain-audio` unless all embedded audio is separately authorized. Add `--auto-description "Your context or commentary"` to provide meaningful review context, `--auto-captions Off` for non-speech videos, or specify a separate `--inbox` and `--exports`. Newly catalogued content is queued once per file fingerprint and preset; unchanged files aren't queued again on restarts. The local export directory has a small auto-queue ledger. Auto mode only renders, never uploads publicly. If the renderer goes offline while processing, the lease automatically expires and safely requeues eligible jobs. After three interrupted attempts, check the local renderer and use Retry. Local source listings remain available while the renderer heartbeat is active and expire after inactivity.

### Publishing

Use Media for private previews, download and management, or Social accounts → Private batch after the owner completes YouTube OAuth setup. Select distinct reviewed cloud videos, confirm the audience, and upload them privately in sequence (maximum 10/day per workspace). Actual video IDs and prior attempts are visible in Private upload history. Upload reservations prevent duplicate attempts for the same asset and channel; any uncertain result stops the batch and must be reconciled in YouTube Studio. All cloud limits still apply. YouTube must be configured and approved before the upload feature is usable. Other platforms use the MP4/CSV publishing package; platform-specific public posting, tags, monetization approvals, campaign submissions and automatic performance collection are not implemented. No platform rate-limit evasion, account rotation or repetitive public spam. Captions and reframing alone do not guarantee monetization or rights clearance.

## Local developer testing

Node 24+ has an included SQLite adapter for local backend tests, with no package installs:
```sh
# Run the full local regression suite (requires Python, Pillow and FFmpeg):
bash test/all.sh
# Or start the private local development fixture:
node test/local.mjs
```
Local preview: http://localhost:8765/slop (test-only in-memory database, access code `local-test-code`, test owner key: 64 lowercase 'a' characters; these are fake fixtures and never accepted by production). The preview binds to loopback only. Do not deploy this test harness or store real credentials in it. The server-side and agent tests use local SQLite, not live Cloudflare. Tests cover local catalog scope, idempotent batch queueing, actual 1080×1920 captioned video rendering using a supplied SRT, no duplicate auto-queue on repeat, stale lease recovery, cancellation, duplicate claim and finish replay, resumable browser/render uploads, scoped automation preferences, and private upload duplicate reservations. The commerce regression suite also verifies offer approval/expiry, catalog and statement imports, actual vs modeled cash, scoped UGC deliverables and a real product-photo MP4. The browserless UI smoke exercises the actual client code with mocked DOM and fetch, not a full browser. The faster-whisper model installation/inference, full browser visual QA, Windows launcher and live OAuth have not been completed in this environment.

## Privacy and security boundaries

No indexing, no navigation/links from the existing site, no public API or media URL without a valid session. This still **does not make the route unknowable**, particularly because the GitHub repository is public. Use a strong personal key per account; the shared code is deliberately not the sole authentication factor. Secrets and private data must never be added to Git. Disable access for former partners. Keep server logs free of tokens and contents. Review the security design and set up encrypted independent backups before sensitive commercial production use. Rate limits, storage limits, origin checks, and session expiration reduce risk but are not a guarantee against all attacks. No arbitrary URL fetching, no platform-login scraping, no bypassing limits, no fake engagement. All uploaded material must be authorized for commercial use; rights declarations are not independent verification.

References:
- https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages
- https://developers.cloudflare.com/workers/configuration/routing/routes/
- https://developers.cloudflare.com/d1/platform/limits/
- https://developers.google.com/youtube/data/guides/uploading_a_video

### Owner-only link clipping (V6)

From Production → **Clip a link**, paste one YouTube watch, youtu.be, Shorts,
embed, or completed live replay URL. The Worker normalizes these to a single
video ID, rejects non-YouTube hosts/channels/playlists, and deduplicates identical
video/settings combinations. No per-video confirmation modal: owner access
and a one-time local opt-in authorize the standing original/authorized-footage
workflow. Do not import externally sourced protected music or sources without
download and commercial reuse authorization. No cookies, private video
authentication, DRM or region/access-block workarounds are used. The same
link may be submitted with changed clip settings for a new version.

The updated Windows launcher reads an explicit `.allow-url-import` marker
in the runner folder, installs `requirements-url.txt` into the existing
virtual environment, and uses an installed Deno or supported Node.js runtime.
The marker is optional; without it URL jobs wait while ordinary uploads work.
Install Deno once from its official site or Windows package manager if neither
runtime is available. Remove the marker and restart to disable URL imports.
The owner renderer claims URL jobs only if it advertises this capability.
No additional cloud bill; acquisition and processing happen on the owner PC.
Limited to public/unlisted individual completed videos at most 3 hours and
1 GB; provider restrictions and extraction failures are surfaced, not bypassed.
Metadata checks reject music-category and music-track sources. Local speech
captions, editorial heuristic, face-aware reframing and actual titles are reused.
Each rendered clip has a separate publishing text file and CSV fields for
description, hashtags and caption; output details allow copying these directly.
All public posting remains separate. No external YouTube video was downloaded
as part of the offline synthetic-source tests.

### Review-to-publish (V7)

Choose **Cloud and local** for video jobs (the default for URL clipping).
Full-quality exports stay on the renderer; when the free cloud quota permits, each
edited clip is uploaded as-is or compressed to a private, bounded review copy.
The exact cloud copy shown in Review & publish is the file sent to the platform.
If the cloud quota is too small, the local master is retained. Remove unneeded
cloud media to reclaim space, or upload a finished MP4.

The Production queue exposes **Retry for review** for failed URL jobs. Update the
renderer first (agent.py, url_import.py, review_copy.py) and restart it. This
retries the existing job, not a second duplicate. Imports choose up-to-720p
renditions within size bounds and distinguish access rejection, unavailable
rendition, and download/merge errors. Availability isn't guaranteed. The opt-in
owner-only URL import remains restricted to authorized individual YouTube
videos, no sign-in or restriction bypass.

**Review & publish** shows actual preview videos, titles, descriptions, hashtags,
paid promotion, and authorized YouTube accounts. Approve clips and destinations,
choose actual intended visibility and audience, then confirm a batch of at most
10 video/account pairs (10 submissions per workspace/day including older private
uploads). YouTube OAuth needs the existing server-side GOOGLE_CLIENT_ID,
GOOGLE_CLIENT_SECRET and OAUTH_ENCRYPTION_KEY configuration and an authorized
channel. Other tracked accounts offer copy/save and profile links only.
The server never retries ambiguous publishing responses automatically; check
Posts and YouTube Studio. Receipts report last provider-confirmed visibility,
upload state and video ID, not a guarantee of public availability or monetization.
The renderer preserves originals; no paid service is used by these changes.

### V16: continuous link-to-review workflow

Production now opens with a one-step, owner-only YouTube link intake for
authorized footage. It uses Best moments, YouTube Shorts, adaptive framing and
automatic speech captions, with advanced settings still available. The focused
job automatically updates, and opens its specific review queue. You still
approve each clip and its reviewed copy, choose destination and visibility,
and confirm the intended audience. Publishing history retains the provider
receipt; actual public delivery remains subject to YouTube.

Cloud storage is a bounded review cache (40 MiB per workspace, 16 MiB per
file, 160 MiB shared and asset-count limits). The renderer keeps full local
masters and verifies the original manifest on review restoration. Under
pressure, only eligible generated temporary copies with a successful provider
receipt, valid manifest provenance and no outstanding attempt or record
reference can be automatically archived. Sources, manual uploads, unposted
drafts and uncertain submissions are never automatically removed. Waiting
review copies can sync automatically when the renderer is idle and there is
safe capacity. An archived copy can also be explicitly restored; its original
asset identity and the prior publishing history are retained. Full or
unavailable storage can still mean local-only results until space opens.
The policy depends on retaining the original local exports and keeping the
renderer running; it is not unlimited cloud storage.

Caption rendering avoids simultaneous bottom caption blocks and preserves
spoken timing. Titles, descriptions and a small number of search-relevant
hashtags come from the selected transcript rather than unrelated trends;
comedy metadata preserves the premise without disclosing the payoff.
Reviewed hashtags also supply bounded structured YouTube tags. Commercial
disclosures are preserved and the reviewed publish path requires paid-
promotion confirmation for commercially tagged clips. The local SRT is
retained, but is not automatically uploaded as a separate YouTube caption
track. No guaranteed views, earnings, or ranking is implied. The existing
daily publication and workspace record limits remain in place.

### Windows renderer update (V16)

On Production or Renderer settings, select **Download Windows update**. Close
the existing renderer window before double-clicking the downloaded
`SLOP_Update_16.cmd`. The self-contained patch includes the reviewed
Python files and Windows launcher, checks their SHA-256 hashes, verifies Python syntax, acquires the
existing export-folder lock, backs up prior files, and rolls back if replacing
a file fails. The standard Downloads extraction path is detected; a folder
picker is used if necessary. Existing models, environment, opt-in markers,
inbox and exports are preserved. The refreshed launcher searches the current
Windows registry PATH and known WinGet FFmpeg package locations, verifies both
FFmpeg and ffprobe, and offers an interactive WinGet install only if necessary.
It never modifies system PATH. The launcher starts again and
prompts for the existing renderer key. There is no remote command-execution
or remote installation channel. The dashboard identifies version 16 by heartbeat. V16 editorial jobs are not
claimed by older renderers; legacy jobs keep their existing version requirements.

The owner can now import Google OAuth Web application client credentials
from the Social accounts screen. First enable YouTube Data API v3 and create
a Web application OAuth client in Google Cloud, using the displayed callback.
The client JSON or ID/secret fields are encrypted with the existing
Cloudflare OAUTH_ENCRYPTION_KEY, never returned in workspace data, and
server-side OAuth uses PKCE/state. Never submit a Google account password.
Existing Cloudflare-provisioned app credentials still take precedence.
App credentials cannot be replaced while any YouTube authorization or pending
OAuth flow exists. The user must still authorize individual social accounts.
Other tracked platforms remain export-only until their real official
developer access and supported publishing integrations are available.


### V10 clip review and recovery

Production now has a generated-video review catalog; unedited source uploads
are not selected by default. The catalog uses the actual workspace upload
allowance and prior provider submission reservations. Each clip must be
reviewed before the selected account/clip pairs are submitted. Other platforms
remain manual unless an official, authorized publishing integration is configured.

A `Local ready` job with an existing export can restore missing private review
copies on a V10 renderer. It verifies the local manifest and all file hashes,
retains previously available copies, and does not download or render the source
again. Newly generated exports include a server-bound manifest fingerprint.
If a local export has been moved or modified, restore the original files before
retrying. Removing a private review copy frees cloud space without deleting
the local master; its completed job remains available for restoration. The
40 MiB workspace / 16 MiB per-file cloud limits continue to apply (local exports
are not subject to those cloud limits). Existing V8+ URL renderers can still
accept normal URL jobs; review-only restoration requires V10.


### V11 speech decoder compatibility

The live renderer reported the PyAV 19 `metadata_errors` compatibility error
from older Faster Whisper releases. The new speech engine uses verified local
FFmpeg to decode mono 16 kHz float waveforms and passes bounded overlapping
arrays directly to the installed speech model, skipping the incompatible file
decoder. Word ownership by absolute midpoint avoids duplicates across chunks.
No package downgrade, remote model API, or extra service is required. Retrying
a job with the known error waits for a V11 renderer instead of being reclaimed
by the old version.

### Platform-aware editing (V12 and V13)

Choose Universal, TikTok, Instagram Reels, YouTube Shorts, Facebook Reels or Snapchat Spotlight when queuing clips. Native captions, Smart reframe, a short source-grounded hook, and platform-aware descriptions/tags are the new editing defaults for link jobs. Use Re-cut on a terminal clip job to create another preset without deleting previous outputs. V12 jobs wait for the V12 Windows renderer; use the authenticated Download Windows update button and double-click the file. See [editing research and benchmark](EDITING_RESEARCH.md) for evidence, implementation assumptions and limitations.


### V13 adaptive clipping and review

The link wizard defaults to Best moments, Adaptive scene, platform-native
captions, and cloud + local review. Pick More clips only when you need a broader
selection; both strategies treat actual speech boundaries as constraints,
not arbitrary slicing. An upper clip count is a maximum, not a quota.
Choose a longer target when the story needs room. A flagged, uncertain
candidate is for manual review; silence-only material has no verified spoken
story. See [V13 editorial evidence and validation](EDITORIAL_V13.md).

Adaptive scene uses bounded scene sampling and optional local OpenCV
face detection. It retains context when uncertain, keeps portrait sources
intact, and can switch between speaker crop, face detail with whole scene,
and whole scene. It is not a lip-reading, active-speaker, or gaming-event model.
Review displays actual source ranges, editorial boundary and story signals,
reason flags and seekable layout segments. Refine this moment queues an
independent one-clip search around that source range. All publication remains
reviewed explicitly, not automatic. Use only original or authorized media.


### V14 Shorts retention, throughput and publication tracking

For Shorts, Best moments now uses stricter narrative and review gates, rather
than treating length or clip count as a goal. Use an actual source premise and
complete payoff, not an unrelated answer, unfulfilled teaser, incomplete list
or generic clickbait. The resulting title, caption and description stay
grounded in the source. Native Shorts captions use compact timed phrases
with safe positioning; Adaptive scene prioritizes legible subject/context
and a neutral matte rather than expensive repeated blur on SDR Shorts.
High-frame-rate sources are normalized before expensive composition, and
uncertain shots retain scene context. Explicit blur and HDR paths remain
supported. See [retention evidence](RETENTION_V14.md) and [render evidence](RENDER_V14.md).

The renderer shows processing times by acquisition, transcription, selection,
render and review transfer. A same-source re-cut can reuse timestamped text
after a process restart. The cache is bounded to 12 entries/24 MiB per
renderer-key scope, with a 72-hour expiry checked on use, and invalidates when
the source content or model file state changes. It is stored locally under
the exports directory in `.transcript-cache`; delete that directory with the
renderer stopped to clear all saved transcripts. It contains transcript text
and timing (not video/audio or credentials). This local cache is not a
substitute for OS-level protection of the renderer computer. Inactive key
scopes are not automatically pruned until accessed. The first transcription
of a new source still incurs speech model work.

Cloud review keeps full original rendered bytes when they fit the existing
file and workspace quotas; otherwise it makes a compact copy and keeps the
full master locally. When storage is constrained, clean high-scoring moments
are prioritized. Review quotas are not increased. No asset or previous
export is automatically deleted.

Posts includes a YouTube upload tracker for SLOP's reviewed API uploads and
legacy direct upload receipts. It reads real YouTube processing status,
visibility, views, likes and comments on request for the current page,
including private uploads when accessible through the existing authorization.
Use account/status filters and the Studio link for deeper analytics. Missing
data is shown as unavailable, not as zero. No new OAuth scopes or publishing
credentials are required. Refresh is throttled at 60 seconds, and does not
alter receipt times or re-upload videos. It does not import every video on
the channel, infer monetization, or provide watch-retention analytics. Older
receipt history is bounded to the latest 1,000 reviewed and 1,000 legacy
receipts. Observations expire after seven days and are bounded separately.

These are measured engineering improvements, not a prediction of earnings or
guarantee of audience retention. Review the candidates before posting. Use
original or authorized media and comply with platform originality,
disclosure, copyright and publishing policies.


### V15 comedy-first context editor

New Highlights jobs inspect full source turns before general selection. Confirmed
setup/reversal/response structures take priority over generic Q&A; the editor
keeps the original delivery and reaction and returns fewer clips if necessary.
YouTube Shorts now starts at a maximum of 60 seconds rather than 35. Focused
re-cuts look 25 seconds earlier and 15 seconds later to recover missing context.
Affiliate and UGC factual editing remains separate. See [V15 validation](COMEDY_V15.md).
