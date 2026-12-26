# Private SLOP workspace

An isolated, no-dependency Cloudflare Worker application intended for `https://kniff.world/slop`. All records and media are server-side. This folder is not a GitHub Pages application; **do not copy the UI to the static site or embed a gate password in JavaScript**. No existing site content, links, theme, or navigation need to change.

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
Local preview: http://localhost:8765/slop (test-only in-memory database, access code `local-test-code`, test owner key: 64 lowercase 'a' characters; these are fake fixtures and never accepted by production). The preview binds to loopback only. Do not deploy this test harness or store real credentials in it. The server-side and agent tests use local SQLite, not live Cloudflare. Tests cover local catalog scope, idempotent batch queueing, actual 1080×1920 captioned video rendering using a supplied SRT, no duplicate auto-queue on repeat, stale lease recovery, cancellation, duplicate claim and finish replay, resumable browser/render uploads, scoped automation preferences, and private upload duplicate reservations. The browserless UI smoke exercises the actual client code with mocked DOM and fetch, not a full browser. The faster-whisper model installation/inference, full browser visual QA, Windows launcher and live OAuth have not been completed in this environment.

## Privacy and security boundaries

No indexing, no navigation/links from the existing site, no public API or media URL without a valid session. This still **does not make the route unknowable**, particularly because the GitHub repository is public. Use a strong personal key per account; the shared code is deliberately not the sole authentication factor. Secrets and private data must never be added to Git. Disable access for former partners. Keep server logs free of tokens and contents. Review the security design and set up encrypted independent backups before sensitive commercial production use. Rate limits, storage limits, origin checks, and session expiration reduce risk but are not a guarantee against all attacks. No arbitrary URL fetching, no platform-login scraping, no bypassing limits, no fake engagement. All uploaded material must be authorized for commercial use; rights declarations are not independent verification.

References:
- https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages
- https://developers.cloudflare.com/workers/configuration/routing/routes/
- https://developers.cloudflare.com/d1/platform/limits/
- https://developers.google.com/youtube/data/guides/uploading_a_video
