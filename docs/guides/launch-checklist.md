# Launch checklist

What has to be decided or set before tubeguessr is public, beyond what the code already does.
Each item names the variable or file it lands in. The variables are documented in
[`.env.example`](../../.env.example); [`compose.prod.yaml`](../../compose.prod.yaml) says which
ones it requires. YouTube's own rules have their own page:
[YouTube compliance checklist](youtube-compliance-checklist.md).

Status is as of 2026-12-04.

## Hosting decides these

- **Build and boot the production images on the deploy host, first thing.** On 2026-12-05
  every app's production build was compiled and booted outside Docker, and the whole e2e suite
  passed against it, but the images themselves could not be built on the development machine:
  its Docker disk was full of other projects' data. Building them is what proves the
  Dockerfiles' `COPY` lines still match the apps. On the deploy host, with `.env` copied from
  [`.env.production.example`](../../.env.production.example) and filled in (compose names the
  first empty one it meets):

  ```bash
  docker compose -f compose.prod.yaml up --build -d --wait
  set -a; . ./.env; set +a
  curl -f "$PUBLIC_API_URL/health/ready"
  curl -f "${PUBLIC_GAME_SERVER_URL/ws/http}/health"
  curl -f "$PUBLIC_WEBAPP_URL/"
  ```

  `--wait` returns only once every service's healthcheck passes; the migrations run first, in
  their own one-shot service. A failure here is a deploy blocker, not a warning.

- **`TRUST_PROXY`, for the backend and the game server.** `compose.prod.yaml` publishes the
  webapp, backend and game server ports directly, with no reverse proxy, and for that layout
  the right value is empty: each server reads a visitor's address from the socket. Put a
  proxy (or a platform's load balancer) in front, and every visitor then arrives from the
  proxy's address and shares one budget for playlist imports and room creation, and a
  streamer's kick bars every viewer at once (bars go by address). Then set
  `TRUST_PROXY` to the number of proxies (`1`) or their subnets, **and** stop the backend and
  game server ports being reachable except through the proxy. Otherwise anyone can send their
  own `X-Forwarded-For` and pick a fresh address per request.
- **TLS and the public addresses.** `PUBLIC_WEBAPP_URL`, `PUBLIC_API_URL` and
  `PUBLIC_GAME_SERVER_URL` must be the `https://` and `wss://` addresses players use.
  A page served over HTTPS cannot open a plain `ws://` connection.
- **Rate limits at the edge.** The servers limit imports (10 an hour per address, 400 a day in
  all) and room creation (20 an hour per address) themselves. A proxy can add a per-address
  request limit on everything, and is the only place a limit holds across several game server
  processes, since each counts on its own.

## Google decides this

- **YouTube Data API quota.** The default is 10,000 units a day, and the import cap
  (`PLAYLIST_IMPORT_DAILY_LIMIT`, default 400) is sized to it. If Google grants more after its
  compliance audit, raise the cap with it.

## Decided by the owner

- **Privacy and terms copy:** approved on 2026-12-04, and the draft notice is gone. The
  privacy page names the operator and a contact address.
- **Audit log retention:** 90 days, enforced in the database
  ([ADR-0016](../adrs/0016-audit-entries-are-kept-for-90-days.md)).

Any change to what the app stores about players (accounts in gameplay, saved nicknames,
analytics) updates `/privacy` in the same change.
