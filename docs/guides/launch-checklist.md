# Launch checklist

What has to be decided or set before tubeguessr is public, beyond what the code already does.
Each item names the variable or file it lands in. The variables are documented in
[`.env.example`](../../.env.example); [`compose.prod.yaml`](../../compose.prod.yaml) says which
ones it requires. YouTube's own rules have their own page:
[YouTube compliance checklist](youtube-compliance-checklist.md).

Status is as of 2026-12-04.

## Hosting decides these

- **`TRUST_PROXY`, for the backend and the game server.** `compose.prod.yaml` publishes the
  webapp, backend and game server ports directly, with no reverse proxy, and for that layout
  the right value is empty: each server reads a visitor's address from the socket. Put a
  proxy (or a platform's load balancer) in front, and every visitor then arrives from the
  proxy's address and shares one budget for playlist imports and room creation. Then set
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

## The owner decides these

- **Privacy and terms copy.** `/privacy` and `/terms` describe what the app does as of the
  date on them. A draft notice stays on both until the owner approves the copy and removes
  `legal.reviewNotice`. What the copy cannot supply on its own:
  - who runs the service and how to contact them, which a privacy policy needs;
  - how long the security audit log keeps entries. Today it keeps them indefinitely,
    including the address digest written when an import is refused.
