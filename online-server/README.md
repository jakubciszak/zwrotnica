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

Results can be retried after temporary network failure (bounded local queue). A result is accepted only for the current UTC day or the previous day during the first UTC hour; each duel expires after 30 days. Daily data is pruned after 120 days; inactive unused profiles expire after 120 days. The player can delete their own online profile and duels. Offline campaign progress remains on-device. IP-based request limits are transient in memory; no request payload/token logs. Abuse is constrained by bounded request bodies, replay ticks and actions, per-player/IP rate limits, deterministic simulation and generated aliases; public internet scale may need stronger bot controls later.

```
node --test tests/online.cjs
```

API Base URL is fixed by `online.js`. Keep online v1 board and scoring rules stable for ongoing daily challenges/duels, and version any subsequent incompatible generator or physics changes.
