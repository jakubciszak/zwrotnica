# Switchyard online service (v1)

Node 24 (built-in SQLite, no third-party packages), single instance. Run from repository root:

```
docker build -f online-server/Dockerfile -t switchyard-online:0.2.0 .
docker volume create switchyard-data
docker run -d --name switchyard-online --restart unless-stopped \
  --memory=192m --cpus=0.5 --pids-limit=64 \
  --security-opt=no-new-privileges --cap-drop=ALL --read-only \
  -e TRUST_PROXY=1 -p 127.0.0.1:18083:8080 \
  -v switchyard-data:/data switchyard-online:0.2.0
```

Reverse proxy the dedicated HTTPS host to port 18083 on the host (or `switchyard-online:8080` on a dedicated internal Docker network). Proxy must strip/overwrite client X-Forwarded-For for `TRUST_PROXY=1`; leave it unset otherwise. Never publish the port publicly. WebView's exact HTTPS app-assets origin and GitHub Pages origin are allowed; configure `ALLOWED_ORIGINS` deliberately (no wildcard). `/api/health` is public. TLS and resource limits handled by proxy/container. Backup the isolated persistent volume; never share PlanCrew secrets/databases. Delete/restore must be scoped to this game.

`POST /api/v1/players` creates a generated alias and opaque bearer token, stored hashed by the service; no email, chat, user-customized profile, advertising or third-party tracking. Daily/season standings are visible to opted-in players, friend duels to participants. Invitation codes are random 64-bit capability strings, usable for one guest. Daily challenges are deterministic by UTC date, monthly score sums best daily points. Duels use same board, difficulty, fixed-step rules and best completed attempt; ties use fewer moves. Replays validate a complete legal win server-side rather than trusting supplied points. A valid replay demonstrates a valid solution, not that it was performed by a human without automation. No prizes or money.

Results can be retried after temporary network failure (bounded local queue). A result is accepted only for the current UTC day or the previous day during the first UTC hour; each duel expires after 30 days. Daily data is pruned after 120 days; inactive unused profiles expire after 120 days. The player can delete their own online profile and duels. Offline campaign progress remains on-device unless a Google-linked adult opts in to private campaign backup. IP-based request limits are transient in memory; no request payload/token logs. Abuse is constrained by bounded request bodies, replay ticks and actions, per-player/IP rate limits, deterministic simulation and generated aliases; public internet scale may need stronger bot controls later.

```
node --test tests/online.cjs
```

API Base URL is fixed by `online.js`. Keep online v1 board and scoring rules stable for ongoing daily challenges/duels, and version any subsequent incompatible generator or physics changes.

## Optional Google sign-in

Anonymous play and online aliases remain supported without Google. Set all three
environment variables to enable optional sign-in: `GOOGLE_CLIENT_ID` (Google OAuth
**Web application** client), `GOOGLE_CLIENT_SECRET` (container secret, never
included in web/Android assets or committed), and `GOOGLE_PUBLIC_BASE_URL` (exact
public HTTPS origin, e.g. `https://switchyard.srv1201847.hstgr.cloud`).
Register the exact HTTPS redirect URI
`https://switchyard.srv1201847.hstgr.cloud/api/v1/auth/google/callback`.
A missing or invalid configuration keeps Google sign-in disabled; anonymous API
routes still work. Use a system browser rather than an embedded WebView.
Do not enable request/access logging of OAuth browser, confirm, or callback
paths at the reverse proxy; Google necessarily returns authorization code and
state parameters in the callback URL. Do not log request/response bodies or
Authorization headers. All responses are no-store.

- `GET /api/v1/auth/google/enabled` → `{enabled}`
- `POST /api/v1/auth/google/start` JSON `{}`, optional valid existing bearer →
  `{browserUrl,pollSecret,verificationCode,expiresIn:600}`. Display the code
  in the game and open the URL in the external browser; never put the code or
  polling secret into the URL. The browser asks the player to enter their own
  game code, then launches authorization with PKCE, nonce, state and secure
  browser cookie binding.
- `POST /api/v1/auth/google/finish` JSON `{pollSecret}` → 202
  `{status:"pending"}` while waiting; 200
  `{status:"complete",token,alias,googleLinked:true,retainedGuest}` exactly once
  after the browser verifies the identity; 409 `google_account_conflict` if
  linking would overwrite another player's existing Google association.
  Poll every 3–5 seconds, never share the secret, and stop after ten minutes.
  A conflict changes neither player; a new attempt without an existing bearer
  can sign in to a previously linked account without merging anonymous progress.
- `GET /api/v1/me` also returns `googleLinked` (identity association) and
  `googleSession` (the presented bearer is a Google-issued game session).
- `POST /api/v1/auth/google/logout` with Google session bearer and JSON `{}`
  revokes only that bearer, returns `{loggedOut:true}`. Original guest bearer
  and other sessions remain valid. Account deletion via `DELETE /api/v1/me`
  removes identity, sessions, results and duels as before.

Only the Google OpenID `sub` claim identifies the account; profile and email
scopes are not requested, Google access/ID tokens are not stored. The app
can link an existing guest alias and retain its scores, or sign into a previously
linked alias from a new device. Google-linked players are excluded from stale
anonymous-profile pruning; existing result retention still applies.
Offline campaign play remains available independently of optional cloud backups.
The service uses a single SQLite database instance and additive tables.
The implementation follows [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect)
with signature and claim validation using Google's public JWKs.

### Browser Google account sign-in (no manual code)

- `POST /api/v1/auth/google/web-start` JSON `{}`, optional existing bearer,
  requires the exact `Origin: https://jakubciszak.github.io` or `Origin: https://zwrotnica.miedzykodem.dev` and returns
  `{browserUrl,pollSecret,expiresIn:600}`. Save the polling secret in the
  current tab and navigate to `browserUrl`. The one-time launch establishes
  a secure HttpOnly SameSite=Lax cookie and redirects to Google with PKCE,
  state and nonce. The existing provider callback and OpenID-only scope are unchanged.
- A valid cookie-bound callback redirects with HTTP 303 to the fixed destination
  `https://jakubciszak.github.io/zwrotnica/#google-return=<proof>` for the original origin, or `https://zwrotnica.miedzykodem.dev/#google-return=<proof>` for the custom domain. The origin is bound to the flow at start.
  Cancellation or verification failure returns `#google-return=cancelled`.
  Invalid browser requests never receive a proof or a redirect. No caller-supplied
  return URL, Google or game token, or polling secret is placed in the fragment.
- Strip the fragment from history immediately and finish with
  `POST /api/v1/auth/google/finish` JSON `{pollSecret,proof}`. The exact initiating origin and both independently
  generated secrets are required and the verified flow can be redeemed only once.
  The legacy manual code and Android app-link paths retain their existing contract.
  The new SQLite column is additive; web flows retain the prior proof-required flag
  so rollback cannot make an already-verified web flow redeemable by poll alone.

### Android Google account sign-in (verified app links)

Before shipping the Android build, serve the repository's `.well-known/assetlinks.json` **unchanged** at `https://switchyard.srv1201847.hstgr.cloud/.well-known/assetlinks.json` via the HTTPS reverse proxy. It must return HTTP 200 with `Content-Type: application/json`, without authentication or redirects. The Play app-signing and sideload fingerprints are intentionally both present. The existing Google OAuth web client and its exact HTTPS callback URL are unchanged; no additional OAuth scopes or client credentials are required. Deploy backend before the app. Preserve the existing manual browser flow for older clients.

Device test after the file is live and Android app is installed:

```sh
adb shell pm verify-app-links --re-verify pl.zwrotnica.game
adb shell pm get-app-links pl.zwrotnica.game
```

Wait for `switchyard.srv1201847.hstgr.cloud: verified`. On a real Android device, tap Google sign-in in Online play once, select an account in the external system browser, and verify that the game resumes with the correct profile. Test both a fresh guest and a previously linked account. Verify cancellation, locale, conflicting accounts, replay, and process recreation. If the browser suppresses automatic navigation, the return page offers a supported HTTPS link and explains enabling supported app links in Android. The return proof is temporary and useless without the independently held poll secret. Never substitute a custom scheme or expose a session token in a URL. See https://developer.android.com/training/app-links/verify-applinks and https://developer.android.com/training/app-links/configure-assetlinks.

### Optional private campaign backup

After the existing local adult declaration and verified Google sign-in, the client can opt in to backing up each country. Guest credentials are insufficient even if linked to a Google identity; a Google-issued game session is required. The server validates the canonical game-save schema with the shipped game validators, strips no unknown fields silently (invalid payloads are rejected), and does not receive driver name, avatar, age, or settings. Campaign scores never enter ranked standings.

- `GET /api/v1/campaigns` returns `{campaigns:{pl:{revision,save},...}}` for the authenticated player only.
- `POST /api/v1/campaigns/{pl|gb|us}` accepts `{revision,save}`. Revision zero creates a new row; an existing revision atomically replaces that row and returns the incremented revision. A stale revision yields `409 campaign_conflict`, never overwriting the newer save.
- The client merges compatible layouts and purchases conservatively; unrelated worlds and overspent purchase merges remain separate until the player chooses a version while preserving the other on-device for recovery.
- `DELETE /api/v1/me` cascades to campaign backups; backups stay in the same private SQLite volume until account deletion. No pruning or ranking policy changes.

Deploy the backend from the complete repository before releasing the updated client. The Dockerfile includes `cloud-campaign.cjs` and the game validators (`levels.js`, `countries.js`, `international-locomotives.js`, `locomotives.js`, `campaigns.js`), and the additive schema creates `campaign_backups` without modifying existing records. No extra credentials, OAuth scopes, CORS origins, services or ports are required.

### Account-free family play
`/v1/family/daily` fetched anonymously; `/v1/family/create` and `/v1/family/join` accept only level/difficulty or random code. Room capability in Authorization header, no player row. `/v1/family/room` GET and DELETE, `/v1/family/result` accepts strict replay proof only. Rooms expire in two hours; no DB writes or replay retention. Do not configure access logs containing family IP addresses, request headers or bodies.

### Punktacja / scoring rules 2

For a successful route: 10 points per distinct track visited by each train, 150 for the bonus station and 100 for the bridge. Move efficiency gives up to 600 points using `round(600 × (target+10)/(target+10+moves))`; the target is the existing three-star move budget, including the detour allowance. Every full second left on the original countdown when the train manually departs earns 4 points (automatic departure earns zero). Repeated loops cannot farm track points. Local workshop extra time is excluded from that time bonus; workshop bonuses remain local. The server independently calculates the same result from the actual fixed-tick replay. Equal totals break ties by fewer moves.

Clients opt in with `?rules=2` on online scoring routes. Existing v1 daily challenges (`d:`), private duels (`f:`) and historical results are not recalculated; rules-2 daily challenges (`d2:`) and monthly standings are separate, and new duels (`f2:`) bind scoring rules on creation. Version 2 clients can still submit a queued legacy proof or join a legacy duel; rules-1 clients cannot join or submit to a rules-2 duel. The `duels.rules` column defaults to 1 for existing records. No new profiles, free text, identifiers or retention changes are introduced.

Campaign backup format 3 preserves per-route currency awards independently of
the best point record. The original 20 units per completed route remain
implicit when migrating older saves; the bounded new award is 15–25 units plus
5 per best star. Compatible saves keep the maximum achieved route award, never
sum duplicate awards. Format 1 and 2 clients can still use their earlier
backups until a format 3 backup is saved, after which older reads/writes are
rejected with 426 for the account. No score, equipment, ownership or historical
purchase price is retroactively changed.

### Published Google Play version notice (0.7.7+)

The application displays its bundled release history offline. An Android
package upgrade is detected locally from package metadata, and the notes are
shown once per version. Only a Play-installed Android build offers the
optional update check. The user must turn automatic checks on (or tap
Check now); no request is made by default. Checks send no credentials, player
ID, installed version, or progress. The server serves identical public
metadata at GET /api/v1/play-release without account or DB operations. Its
network address is used for delivering the response. The app opens only the
fixed Play listing following a user tap; Play handles availability, parental
controls, signing and installation. There is no update SDK or APK installer.

The production service reads /data/play-release.json, or PLAY_RELEASE_FILE
if supplied. This is intentionally separate from GitHub/Pages/server version.
After **verified** Play activation of a version, atomically update the file
with a schema 1 object: each channel is null or an object containing integer
code and semver version. For example, after version 18 is actually active on
internal testing:

    {"schema":1,"internal":{"code":18,"version":"0.7.7"},"production":null}

For legacy preproduction clients, `internal` is the latest **verified active test release announcement**, whether the release is on the internal track or closed Alpha. Track-specific facts may be retained separately in the backing file as `internalTrack` and `alpha` (not returned by the schema-1 API). Update the announcement promptly when Alpha becomes active. This does not claim that a particular account is eligible; Google Play confirms eligibility. Never advertise an uploaded draft or a version still in review. Before the
public launch, change releaseChannel in the client to production and maintain
only the confirmed public version in the production field. Preserve the
other channel when updating either field. The UI explicitly says the store
will confirm availability for the account; propagation and eligibility
remain controlled by Play. Missing/malformed metadata fails closed. For each
future release prepend its bilingual entry to releaseHistory in game.js and
match the Android manifest; the package contract asserts that version.

### Rules 3: reserved attempts and live duel status

The upgraded client requests `?rules=3`. New daily IDs are `d3:YYYY-MM-DD` and new private-duel IDs are `f3:code`. Legacy rules 1 and 2, stored results, queued proofs, and duels retain their existing semantics; daily/monthly rankings remain partitioned by version. Older clients receive 426 for new duel IDs. Deploy the server (including `attempts.cjs` and additive SQLite table) **before** the new client. Existing clients continue to work during rollout.

- Before starting/restarting a ranked run, the client reserves an attempt with `POST /v1/attempts?rules=3 {id,attempt}` (128-bit random nonce). The server records one provisional failure; retries of the same nonce are idempotent while it is current. Winning requires the current nonce plus verified replay at `POST /v1/results?rules=3 {id,attempt,proof}`. Only a successful current replay clears that reservation. Abandoning, failing, restarting or closing without a confirmed win leaves the charge. Earlier failed/stale attempts cannot be settled later. A repeated accepted result returns the previous receipt.
- Ranking score = max(0, best independently verified raw score − 100 × outstanding unsuccessful attempts). Unsuccessful attempts affect the existing best immediately and survive process restart. A currently running attempt is provisionally counted as unfinished; verified completion removes its own provisional charge. No trusted client-supplied score, elapsed wall time, or claim about human vs scripted solving.
- During a private duel, `POST /v1/attempts/live?rules=3 {id,attempt,phase,progress}` shares bounded in-session progress (estimated %, not authoritative score). The other seat receives phase and progress only, with existing alias for account-backed games. Only accepted replay can declare a finished run. Stale heartbeat becomes “away” after 15 seconds; polling pauses while hidden/menu/dialog. Daily attempts use only the failed phase for explicit failure.
- Family equivalents `/v1/family/attempt`, `/v1/family/live` and `/v1/family/result` require the existing seat capability and nonce. Family room state, live events, attempt counters and verified result receipts exist in RAM only; no account or personal data, no messages, no client action history retained beyond replay validation, no access logging. Existing room TTL remains 2 hours. Family daily challenge remains purely local after loading the board and does not reserve or transmit attempts.
- The adult attempt state uses the existing profile and challenge IDs, is deleted with the account/duel, pruned after 120 days for daily records and after 30 days for duels. Only recent duel status is held in an in-memory map with a capacity bound; no new user identifiers. An accepted replay demonstrates a valid solution, not proof that a human did not precompute it.

### Private co-op pilot: shared dispatch
The family panel offers an invite-only room without an account. There is one server-generated board, with Player 1 controlling the left half and Player 2 the right. The first eight tier layouts are available; both seats ready up to start the original planning countdown. During planning, either seat can vote for early departure; the train starts early only with both present votes, while an accepted rotation or pause clears the votes. Countdown expiration still departs automatically. The server advances the same fixed-step simulation used by replay verification. Commands apply in server receive order; each seat has a monotonically increasing sequence and each rotation includes the expected prior tile orientation. Only the owner of the tile can rotate it, and all occupied/locked tile checks remain authoritative. There is one win/loss and team score, not a leaderboard.

- Endpoints under /v1/family/coop/: POST create {level,difficulty}, POST join {code}, GET/DELETE room, POST action {seq,type} for ready/pause/depart or {seq,type:"rotate",tile,sign,expected}. Room state is returned only to an authenticated seat. Invite and seat capabilities are random; there is no profile/Google token, free text, chat, user-customized name, third-party SDK, or database write.
- State polls occur every 800 ms in the visible co-op panel; there is a separate bounded 180/min seat and 600/min IP budget, and stricter room creation/join limits. A server-clock simulation advances lazily up to the oldest active seat's 5-second heartbeat cut-off, so a connected player cannot unilaterally continue after the other becomes absent. Explicit pause or away resets both ready votes. Both must be present and ready to resume. Browser tab closure/server restart cannot recover a room capability; reconnect from the same running page is supported. Gameplay state, seats, and result expire on room end or within two hours. Maximum 250 rooms, 24,000 simulation ticks, 2,048 rotations per room. No access logs with IP, credentials or body.
- The pilot uses the existing pixel-art tiles, scenery, switches, stations and locomotives. Portrait rotates the board coordinates so blue/left becomes upper and gold/right becomes lower; orientation and gesture mapping never change authoritative tile indices. A server-computed pose gives locomotive centre and heading from the verified simulation geometry; the client renders discrete snapshots and does not predict motion. Shared countdown and occupancy remain authoritative. Mobile tap/hold and desktop right-click reuse the ordinary turn gesture; the next-turn reverse control is an accessible fallback. No public matchmaking, replay storage, campaign rewards, or persistent co-op results. Levels 9+ and additional switching/role patterns can follow the pilot. Web/mobile assets remain existing online.js/online.css; deploy server with coop-rooms.cjs before client.
- Tested: two independent mobile Chromium contexts, both touch-rotate separate zones on the same board, see each other's changes, pause/resume by both, solve together under server ticks; API also verifies simultaneous commands, idempotent retry, stale tile/foreign zone rejection, occupied rail rejection, absence cutoff, room expiry, and zero profile/result DB rows. A real Google Play device and production load test are not part of this test.

## Independently publishing regional postcards

The web and Android game includes an offline copy of all 54 illustrations in
17 regions. A one-time client/server upgrade adds content fetching; subsequent
postcard changes need **no game release, APK/AAB, server image rebuild or database
migration**. The server reads public data from the dedicated
`POSTCARD_ROOT` (default `/data/postcards` in the same persistent Switchyard
volume). The client restores the cached catalog locally on startup and retrieves
the same public catalog for every player only when they explicitly open a
regional postcard (at most once per 30 minutes per running session). Ordinary
offline play and account screens do not trigger this download. The catalog takes
effect on the open or next postcard visit once the manifest and every illustration
are verified and stored atomically in the local cache. No progress, reward state,
selected region, account, cookie, device ID, referrer or remote code is sent or
loaded. An unavailable or corrupt update leaves the last verified snapshot
unchanged; a fresh offline install uses its bundled catalog.

Content authoring uses a plain UTF-8 `regions.json` and WebP files. The existing
region IDs and two languages (Polish, English) must remain present, but region
names, intros, place descriptions, images, ordering, and the number of places
can change. Every place is a five-element array:
`["slug","Polish title","English title","Polish caption","English caption"]`.
Its artwork is `postcard-slug.webp`. Slugs are unique lowercase ASCII letters/
hyphens; keep stable IDs for edits. Use static 16:9 WebP, 320×180 to 1280×720,
at most 512 KiB per image; 120 places total, up to 12 per region, 16 MiB unique
images per catalog. No HTML, URLs, animations, control characters, tracking
parameters, or executable content. Keep facts accurate and illustrations
original, family-appropriate and geographically truthful.

On the authorized content authoring machine (Node.js 24 and WebP's `dwebp`
decoder, e.g. `brew install webp` on macOS):

```sh
# Once: make an editable content workspace from the shipped catalog.
node online-server/publish-postcards.cjs export ./author-postcards
# Edit regions.json and postcard-*.webp in that workspace.
# Each prepare target must be a new directory.
node online-server/publish-postcards.cjs prepare ./author-postcards ./postcard-pack
node online-server/publish-postcards.cjs verify ./postcard-pack
```

Preparation validates every actual WebP using the decoder, checks the schema
and file limits, emits immutable SHA-256-addressed assets and a content-addressed
manifest v1. Keep the authoring workspace in the operator's approved source
repository/storage (not an end-user file upload endpoint). The prepared pack
contains only data, not JavaScript.

After the one-time backend upgrade has been deployed, transfer the prepared
pack via the existing authorized SSH/deployment channel to a new temporary
directory on the Hostinger machine. Example commands on that machine, using
the already running Switchyard container (adjust staging directory to a
unique authorized path; do not overwrite existing files):

```sh
# Obtain the active revision first for rollback, or note there is no catalog.
docker exec switchyard-online node online-server/publish-postcards.cjs verify /data/postcards
docker cp ./postcard-pack switchyard-online:/tmp/postcard-pack-NEW
docker exec switchyard-online node online-server/publish-postcards.cjs verify /tmp/postcard-pack-NEW
docker exec switchyard-online node online-server/publish-postcards.cjs publish /tmp/postcard-pack-NEW /data/postcards
# Verify public HTTPS manifest plus one hashed asset:
curl --fail --silent https://switchyard.srv1201847.hstgr.cloud/api/v1/postcards/manifest
# Rollback: previous revision printed by verify above, after reviewing result.
docker exec switchyard-online node online-server/publish-postcards.cjs rollback /data/postcards PREVIOUS_SHA256_REVISION
```

Publication writes immutable images first, saves the revision manifest, and
replaces `manifest.json` with a same-filesystem atomic rename last. A corrupt
or partial staging pack cannot replace the active catalog. Retain revision
manifests and referenced assets for rollback and in-flight requests; don't
delete assets during publication. Back up the catalog separately from player
data. Rollback uses the same validation and atomic rename, and clients accept
the previous content digest on their next refresh. Content-only CI can invoke
the same prepare/verify/publish commands after a reviewed content change;
there is no public PUT/POST upload route. Keep SSH/deployment credentials
separate from content files. Do not enable per-user/content-view analytics or
content-access request logs; network addresses are necessarily processed for
the HTTPS transit.

The public API accepts only exact GET paths
`/api/v1/postcards/manifest` and
`/api/v1/postcards/assets/<lowercase-sha256>.webp`, with no query parameters.
CORS retains existing exact origins, and responses contain no player data.
The Android WebView allows only those two GET resource paths, not navigation,
additional origins, scripts or arbitrary URLs from the manifest.

### Isolated deployment (no interruption to private games)

For hosts already running live multiplayer, prefer a separate content-only
container built once with `online-server/Dockerfile.postcards`. It uses only
its own persistent `/data/postcards` volume; do not mount the online game's
player database or credentials. Start it on the existing reverse proxy's
internal Docker network without publishing a host port. Route
`/api/v1/postcards/*` before the existing `/api/*` proxy to the content service
and preserve all other routes. The isolated handler rejects any other path,
non-GET request, unknown origin, and query parameter. There are no per-request
logs. Validate and gracefully reload the proxy without replacing or restarting
the online-game container. Run the serving container with read-only root and
content volume; the publisher gets temporary write access in a separate,
network-disabled container. Do not mount the authoring workspace, private data,
or other service volumes. Example for the dedicated Hostinger content volume:

```sh
# On Hostinger, after transferring a reviewed pack to a new staging directory.
# The serving container must use the same named volume mounted read-only.
docker run --rm --network none \
  -v switchyard-postcards:/data/postcards \
  -v /path/to/verified-pack:/seed:ro switchyard-postcards:0.9.2 \
  node online-server/publish-postcards.cjs publish /seed /data/postcards
# Rollback uses the prior verified content revision (no restart).
docker run --rm --network none \
  -v switchyard-postcards:/data/postcards switchyard-postcards:0.9.2 \
  node online-server/publish-postcards.cjs rollback /data/postcards PREVIOUS_SHA256_REVISION
```

No container rebuild or proxy reload is needed per content revision.

### Private co-op invitation links

The copied link is `https://zwrotnica.miedzykodem.dev/coop?code=<16 lowercase hex>`. It carries only the private, short-lived room invitation; seat capability, identity and Google details never appear in the link. The exact `/coop` route must serve the normal static game entry without an external redirect, stripping the query from the upstream request and using `Referrer-Policy: no-referrer` without logging the invitation. The game consumes the exact validated query once, cleans the browser URL, joins only that room and preserves any existing active seat. Ordinary page loads and malformed invite URLs never join a room. Both Android variants declare a verified exact `/coop` HTTPS app link; publish the same unchanged `.well-known/assetlinks.json` at the new host, then verify the domain association. The native Activity accepts only the exact HTTPS authority/path and single lowercase invitation field and delivers it to the local game via targeted WebView message, not a public JavaScript interface. No extra permissions, account access or backend routes are required.

### Local progress reset

Settings → Reset progress explicitly confirms a permanent reset on this device only. It starts every campaign and Tourist country again, clears classic results, local achievements, earned locomotives/uniforms, tokens, upgrades and viewed tutorial/curiosity state. The user's identity, avatars (starter driver uniform), preferences and prior recovery copies remain. No server API deletes or overwrites data for a reset. An active web/cloud or Play Games backup/recovery operation blocks confirmation until it completes. The device persists the sync pause before resetting, so neither a reload nor passive Google authentication restores progress automatically. Existing remote copies stay intact; if the player later explicitly enables/resumes synchronization or chooses recovery, the old copy may restore progress. A reset does not create another local recovery archive.
