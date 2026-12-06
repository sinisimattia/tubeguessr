# Contributing to tubeguessr

Thanks for wanting to help. This page covers everything technical: how to run the game
locally, how the code is laid out, and how a change gets in.

Before building anything sizeable, read what the game is and the rules it lives under:
[RFC-0001](docs/rfcs/0001-tubeguessr-game-design.md). YouTube's API terms bind every round
(no titles, channels or video during play, thumbnails credited and never re-hosted); the
[YouTube compliance checklist](docs/guides/youtube-compliance-checklist.md) maps each rule
to the code that meets it. A change that breaks one of them can't be merged, however fun it is.

## Prerequisites

- [Docker](https://www.docker.com/) with Compose v2 (`docker compose`)
- Node.js 22 (optional: only needed on the host for editor tooling and for running checks;
  `npm run dev:up` installs every dependency inside the containers from the committed
  `package-lock.json`, so a host install is never required just to bring the stack up)

## Quick start

```bash
cp .env.example .env
npm run dev:up
```

`.env` is required: the compose files name no address, port or credential of their own, and
stop with the missing variable's name. With `.env.example`'s values:

| Service     | Address (variable)                                                      |
| ----------- | ----------------------------------------------------------------------- |
| Webapp      | [http://localhost:3001](http://localhost:3001) (`PUBLIC_WEBAPP_URL`)    |
| Backend API | [http://localhost:3000](http://localhost:3000) (`PUBLIC_API_URL`): liveness at `/health`, readiness at `/health/ready`, OpenAPI at `/api/docs` |
| Game server | `ws://localhost:2567` (`PUBLIC_GAME_SERVER_URL`), health at `/health`   |

A port that is busy on your machine is changed in `.env` (`WEBAPP_PORT` and the matching
public address, say), never in a compose file.

**No YouTube API key? No problem.** Without `YOUTUBE_API_KEY` the backend serves a small
fixture catalogue. Paste `https://www.youtube.com/playlist?list=PLfixture0001` on the
"Create a game" page to get a playable 7-video playlist. Its videos aren't real, so
thumbnails show YouTube's grey placeholder. With a key in `.env` (see `.env.example`), any
public playlist works. The fixture catalogue is refused in production.

Tear the stack down with `npm run dev:down`, or wipe its volumes too with `npm run dev:reset`.

The dev containers mount this checkout and write build output into it (`dist/`, `.nuxt/`).
They do that as whoever owns the checkout, not as root, so on Linux everything they leave
behind is yours to delete; `docker/dev-entrypoint.sh` says how. Start the stack with
`npm run dev:up` rather than a bare `docker compose up`: it first runs
`docker/prepare-mounts.mjs`, without which Docker itself creates an empty, root-owned
`node_modules` here that a later host `npm ci` cannot write to.

## How the code is laid out

An [NX](https://nx.dev/) / npm-workspaces monorepo.

| Path               | What it is                                                                 | Guidance                                               |
| ------------------ | -------------------------------------------------------------------------- | ------------------------------------------------------ |
| `libs/core`        | Framework-agnostic domain: game rules, scoring, entities, `I*Service` contracts, conformance suites | `libs/core/CLAUDE.md` → `libs/core/STANDARDS.md` |
| `apps/game-server` | [Colyseus](https://colyseus.io/) server that runs the rooms, authoritative over every round | [`apps/game-server/README.md`](apps/game-server/README.md) |
| `apps/backend`     | NestJS REST API + TypeORM (PostgreSQL): playlist imports, accounts         | `apps/backend/CLAUDE.md` → `apps/backend/STANDARDS.md` |
| `apps/webapp`      | Nuxt 4 / Vue 3 frontend, with a Storybook for every component              | `apps/webapp/CLAUDE.md` → `apps/webapp/STANDARDS.md`   |
| `e2e`              | Playwright end-to-end suite, run against the dev stack                     | the header of each spec                                |

Two rules shape everything else:

- **Game rules live in `libs/core`, once.** The game server and the webapp import them
  (scoring, ranking, settings limits, the room protocol's message names) and never restate
  them. Core imports no framework.
- **The game server is authoritative.** Clients send intentions (start, guess, next); the
  server decides, and never sends anything about a round's answer before its reveal.

## Common tasks

Run via NX, per project or across everything that changed:

```bash
npx nx <target> <project>       # e.g. npx nx test game-server
npx nx run-many -t <target>     # e.g. npx nx run-many -t lint
npm run affected                # lint, test, build, typecheck… only what changed
```

| What                       | Command                                                   |
| -------------------------- | --------------------------------------------------------- |
| Unit tests                 | `npx nx test <core \| game-server \| backend \| webapp>` |
| Lint / types               | `npx nx run-many -t lint,typecheck`                       |
| Storybook                  | `npm run storybook -w apps/webapp` (port 6006)            |
| Atomic Design layer check  | `npx nx layers webapp`                                    |
| Core purity check          | `npx nx purity core`                                      |
| Database migrations        | `npm run dev:migrate`                                     |
| Logs                       | `npm run dev:logs`                                        |

These run on the host's Node, not in a container, so use Node 22: `package.json` pins it,
and a green run on another version says less than it seems.

### End-to-end tests

```bash
npx playwright install chromium   # once, about 150 MB
npm run dev:up                    # wait until webapp, backend and game-server are healthy
npx nx e2e e2e                    # add `-- --headed` to watch
```

The suite plays real games against the dev stack: two players through a private room, a
reload mid-round, and a streamer hosting viewers. It reads the webapp's address from
`PUBLIC_WEBAPP_URL` in the root `.env`; `E2E_BASE_URL` points it at another webapp.

## Making a change

1. **Open an issue first** for anything bigger than a fix, so we can agree on the approach
   before you write it.
2. **Fork, then branch** from `main`: `feature/short-description` or `fix/short-description`.
3. **Test what you change.** New behaviour comes with a test that fails without it. Rules
   go in `libs/core` with their tests; rooms get `@colyseus/testing` specs; components get a
   story and, where they have logic, a Vitest spec.
4. **Run the checks** (`npm run affected`, plus `npx nx e2e e2e` if you touched a flow).
5. **Commit** in the imperative mood ("Add …", not "Added …"), one logical change per
   commit ([git conventions](docs/standards/git.md)).
6. **Open a pull request** against `main` describing what changes for players and why.

A few house rules:

- **Don't regenerate `package-lock.json`.** Add a dependency with `npm install <pkg> -w <workspace>`
  and commit only the lines it adds.
- **Anything that changes what the app stores about players** updates `/privacy` in the
  same change.
- **User-facing text goes through i18n** (`apps/webapp/app/locales/en.json`), never inline.

## Documentation

- [`docs/rfcs/`](docs/rfcs/): what the game is and why
- [`docs/adrs/`](docs/adrs/): decisions that would be expensive to reverse
- [`docs/plans/`](docs/plans/): implementation plans
- [`docs/guides/`](docs/guides/): walkthroughs, including the
  [launch checklist](docs/guides/launch-checklist.md)
- [`docs/architecture/`](docs/architecture/): system boundaries
- [`docs/standards/`](docs/standards/): the authoritative cross-package rules; docs win on
  conflict with any package's own notes

`CLAUDE.md` explains how the packages and docs fit together (it doubles as orientation for
AI coding agents, whose definitions live in `.claude/agents/`), and `forge.json` records the
[Forge](https://github.com/sinisimattia/forge) template this project was generated from.

## License

By contributing you agree that your contributions are licensed under the project's
[MIT License](LICENSE).
