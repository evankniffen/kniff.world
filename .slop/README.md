# Private SLOP workspace

An isolated, no-dependency Cloudflare Worker application intended for `https://kniff.world/slop`. All records and media are server-side. This folder is not a GitHub Pages application; **do not copy the UI to the static site or embed a gate password in JavaScript**. No existing site content, links, theme, or navigation need to change.

## Scope

- Private, invite-only individual workspaces; the owner can invite, revoke unused invitations, and suspend/reactivate members without reading their private records.
- Shared access code **plus** one-time invitation/personal access keys (64 random hex characters). The short shared code is not sufficient to authenticate. Owner key and access code are server secrets; no production credentials are in source.
- Content library: real private upload, streaming/range preview, download, deletion, file signatures, enforced file/user/global storage quotas.
- CRUD for paid campaigns, partnership notes, social account records, production jobs, publishing plans, manually recorded post URLs/views, and pending/settled/reversed payouts.
- A revocable local renderer device key. The included Python agent claims queued jobs, downloads authorized media, uses the previous free Python/FFmpeg renderer, uploads resulting media, and marks the job ready or failed. It does not run arbitrary commands from briefs.
- Optional genuine YouTube OAuth and private test uploads. Google credentials, encryption secret and provider-side registration must be configured before use. Other networks are **tracked profiles**, not live OAuth connections; their product tags, publishing, revenue retrieval and campaign submissions are not implemented.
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

Before real users join, verify the homepage and notable public pages are unchanged, both Worker routes resolve over HTTPS, anonymous /slop/api/me and /slop/app.js return 404, and invitations, media access, suspension and rendering work against actual D1. Route matching and Worker limits must be verified in the actual zone. The account credentials, DNS settings and D1 ID are not provided in source. The Worker fails closed when secrets or DB binding are missing. No actual Cloudflare deployment is performed by committing this folder.

### YouTube (optional)

Create a Google Cloud OAuth web client with redirect URI `https://kniff.world/slop/oauth/google/callback`, enable YouTube Data API v3 and configure consent/verification as Google requires. Set the following Worker **secrets** interactively:

- GOOGLE_CLIENT_ID
- GOOGLE_CLIENT_SECRET
- OAUTH_ENCRYPTION_KEY (separate random 32-byte hex key)

No personal YouTube passwords are collected. Access is OAuth, state + PKCE, and the refresh token is encrypted using AES-GCM with the per-connection ID as additional authenticated data. Private upload requires explicit consent and an audience designation. Disconnect attempts provider-side token revocation. Google OAuth and remote upload need live account testing; approval and quotas apply. Use Google account settings to revoke access if the integration is unavailable.

### Local rendering

Install Python, Pillow and FFmpeg/ffprobe (no paid services). In the signed-in dashboard: Production → Connect renderer → Generate key. In `runner/`:

```sh
python -m pip install -r requirements.txt
python agent.py
```

Paste your renderer key when prompted. Keep this computer awake. The agent requests only its own queued jobs, uses structured slide copy or authorized clip inputs, mutes clip audio unless authorized, and uploads supported output files to the originating account. It doesn't use a paid LLM or automatic URL ripping. The current clip selection uses time windows (and local renderer supports optional SRT); no subject tracking or automatic transcript generation is wired into the web runner. Render outputs are limited by available storage. A failed or interrupted job can be edited back to Queued after inspecting outputs; do not blindly retry uncertain uploads. Revoke a key or suspend the partner to stop future device requests. Run `python agent.py --once` for a single job.

## Local developer testing

Node 24+ has an included SQLite adapter for local backend tests, with no package installs:
```sh
node --test test/security.mjs
node test/local.mjs
```
Local preview: http://localhost:8765/slop (test-only in-memory database, access code `local-test-code`, test owner key: 64 lowercase 'a' characters; these are fake fixtures and never accepted by production). The preview binds to loopback only. Do not deploy this test harness or store real credentials in it. The server-side and agent tests use local SQLite, not live Cloudflare. Browser visual QA and live OAuth have not been completed in this environment.

## Privacy and security boundaries

No indexing, no navigation/links from the existing site, no public API or media URL without a valid session. This still **does not make the route unknowable**, particularly because the GitHub repository is public. Use a strong personal key per account; the shared code is deliberately not the sole authentication factor. Secrets and private data must never be added to Git. Disable access for former partners. Keep server logs free of tokens and contents. Review the security design and set up encrypted independent backups before sensitive commercial production use. Rate limits, storage limits, origin checks, and session expiration reduce risk but are not a guarantee against all attacks. No arbitrary URL fetching, no platform-login scraping, no bypassing limits, no fake engagement. All uploaded material must be authorized for commercial use; rights declarations are not independent verification.

References:
- https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages
- https://developers.cloudflare.com/workers/configuration/routing/routes/
- https://developers.cloudflare.com/d1/platform/limits/
- https://developers.google.com/youtube/data/guides/uploading_a_video
