# syntax=docker/dockerfile:1
# Built from the REPO ROOT context (npm workspaces hoist deps to the root).
#   docker build -f apps/game-server/Dockerfile --target <dev|prod> .

# --- base: install the whole workspace once ---
FROM node:22-bookworm-slim AS base
WORKDIR /app
ENV NODE_ENV=development
# Manifests first for layer caching; npm ci installs every workspace from the root lockfile.
COPY package.json package-lock.json nx.json .npmrc ./
COPY apps/game-server/package.json apps/game-server/
COPY apps/backend/package.json apps/backend/
COPY apps/webapp/package.json apps/webapp/
RUN npm ci

# --- dev: restart on change (source bind-mounted by compose) ---
FROM base AS dev
COPY . .
# Runs CMD as the owner of the bind-mounted checkout rather than root — see the script.
# Invoked through `sh`, so it does not depend on the generated copy keeping an exec bit.
COPY docker/dev-entrypoint.sh /usr/local/bin/dev-entrypoint.sh
ENTRYPOINT ["sh", "/usr/local/bin/dev-entrypoint.sh"]
EXPOSE 2567
# `start:dev` maps `@tubeguessr/core/*` to core's SOURCE (tsconfig-paths), so unlike the
# backend's compiled output this needs no `libs/core/dist` to exist first.
CMD ["npm", "run", "start:dev", "-w", "apps/game-server"]

# --- build: compile the game server to apps/game-server/dist ---
FROM base AS build
COPY . .
RUN npx nx build game-server

# --- prod-deps: drop devDependencies from the already-built tree ---
FROM build AS prod-deps
RUN npm prune --omit=dev

# --- prod: slim runtime, no toolchain, production node_modules only ---
FROM node:22-bookworm-slim AS prod
WORKDIR /app
ENV NODE_ENV=production
COPY --from=prod-deps /app/package.json /app/package-lock.json /app/.npmrc ./
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=prod-deps /app/apps/game-server/node_modules ./apps/game-server/node_modules
COPY --from=prod-deps /app/apps/game-server/package.json ./apps/game-server/package.json
# The compiled output keeps bare `require('@tubeguessr/core/...')` specifiers: `paths` is a
# compile-time mapping and tsc never rewrites them. Node resolves them through the
# `node_modules/@tubeguessr/core` workspace symlink to `libs/core`, then through core's
# `exports` into `libs/core/dist`. Without these two lines the symlink dangles and the
# container dies at start-up with MODULE_NOT_FOUND (the same arrangement as the backend's).
COPY --from=build /app/libs/core/package.json ./libs/core/package.json
COPY --from=build /app/libs/core/dist ./libs/core/dist
COPY --from=build /app/apps/game-server/dist ./apps/game-server/dist
WORKDIR /app/apps/game-server
EXPOSE 2567
# `node` as PID 1 receives `SIGTERM` from `docker stop` directly, where `npm start` would
# sit between them and not forward it. The path is the one `package.json`'s `start` names.
CMD ["node", "dist/apps/game-server/src/main"]
