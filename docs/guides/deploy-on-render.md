# Deploy the prototype on Render

A free, shareable tubeguessr for playing with friends, deployed from `main` by the
[`render.yaml`](../../render.yaml) Blueprint. This is a prototype setup, not the launch one;
the [launch checklist](launch-checklist.md) covers that.

## What the free plan means for players

| Limit | What players notice |
| --- | --- |
| A service sleeps after 15 minutes with no traffic; waking takes about a minute | The first visit after a quiet spell is slow. Open the site a minute before game night. |
| 750 free instance hours a month per workspace, shared by the three services | Only awake time counts, so evening play is well inside it. |
| Free Postgres expires 30 days after creation, then is deleted after 14 more | Imported playlists are lost and the API stops until the database is recreated (see below). |
| 512 MB RAM, 0.1 CPU per service, one instance | Plenty for a few rooms of friends; a 300-viewer stream would be too much. |
| A restart or redeploy drops rooms in progress | Pushing to `main` mid-game ends that game. |

## 1. Get a YouTube Data API key

The API refuses to start in production without one.

1. Open the [Google Cloud console](https://console.cloud.google.com/) and create a project
   (for example `tubeguessr`).
2. **APIs & Services → Library**: search for **YouTube Data API v3** and click **Enable**.
3. **APIs & Services → Credentials → Create credentials → API key**. Copy the key.
4. Click the key to edit it. Under **API restrictions**, choose **Restrict key** and select only
   **YouTube Data API v3**. Leave **Application restrictions** at **None**: Render's free
   services have no fixed outgoing address to allow. Save.

The default quota is 10,000 units a day; the app caps itself at 400 playlist imports a day to
stay inside it. It costs nothing.

## 2. Create the Blueprint

1. Sign up at [render.com](https://render.com) with GitHub, and allow Render access to the
   `tubeguessr` repository.
2. **New → Blueprint**, pick the repository, branch `main`. Render reads `render.yaml` and
   lists one database and three web services: `tubeguessr-api`, `tubeguessr-game` and
   `tubeguessr-web`.
3. Render then asks for the values marked `sync: false`. Each service gets
   `https://<service-name>.onrender.com`, so with the names above:

   | Service | Variable | Value |
   | --- | --- | --- |
   | tubeguessr-api | `PUBLIC_WEBAPP_URL` | `https://tubeguessr-web.onrender.com` |
   | tubeguessr-api | `PUBLIC_API_URL` | `https://tubeguessr-api.onrender.com` |
   | tubeguessr-api | `YOUTUBE_API_KEY` | the key from step 1 |
   | tubeguessr-game | `BACKEND_INTERNAL_URL` | `https://tubeguessr-api.onrender.com` |
   | tubeguessr-web | `NUXT_PUBLIC_API_BASE` | `https://tubeguessr-api.onrender.com` |
   | tubeguessr-web | `NUXT_PUBLIC_GAME_SERVER_URL` | `wss://tubeguessr-game.onrender.com` |

   No trailing slashes. If a name is already taken anywhere on Render, Render adds a suffix
   (`tubeguessr-api-x7k2.onrender.com`). Once the services exist, compare each service's URL
   at the top of its page with the table. Fix any that differ under **Environment**; saving
   redeploys that service.
4. **Apply**. The first build of each image takes several minutes.

## 3. Check the first deploy

- `https://tubeguessr-api.onrender.com/health/ready` answers `200`. The API's
  log shows the migrations running before Nest starts.
- `https://tubeguessr-game.onrender.com/health` answers.
- `https://tubeguessr-web.onrender.com` loads. Create a game with a real public playlist and
  join it from a second browser or phone.

If a check fails:

- **The API log says `permission denied to create role`.** Render's database user cannot
  create the restricted role the first migration makes. Tell Claude: the fix is to run the
  API as the database's own user, which gives up the append-only audit log. A prototype
  without accounts does not use that log.
- **`PORT is required`.** Render did not set `PORT`. Add `PORT` = `10000` to that service.
- **The browser console shows a CORS error.** `PUBLIC_WEBAPP_URL` on the API does not match
  the webapp's address exactly.
- **Joining a room fails.** `NUXT_PUBLIC_GAME_SERVER_URL` must start with `wss://`.

## Every push to `main` deploys

Each service redeploys when a commit lands on `main` (`autoDeployTrigger: commit`) that
touches its own app, `libs/core`, or the root `package.json`/`package-lock.json`
(`buildFilter`). A docs-only commit deploys nothing.

## When the database expires

The database stops working 30 days after it was created. To start over: delete `tubeguessr-db` in the
dashboard, then open the Blueprint and **Sync** it. Render creates a fresh database, and the
API migrates it on its next start. Imported playlists are lost; games start again from a
pasted link.
