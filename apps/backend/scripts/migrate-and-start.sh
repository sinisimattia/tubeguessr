#!/bin/sh
# Runs the migrations, then starts the API, in one container. For hosts with no separate
# one-shot migration step (compose.prod.yaml has one, the `migrate` service, and does not
# use this script).
#
# Reads the same variables compose.prod.yaml hands its two services:
#   MIGRATION_DATABASE_URL  the schema owner's connection, used only by the migrations
#   APP_DB_ROLE, APP_DB_PASSWORD  the restricted role the first migration creates
#   DATABASE_URL            the API's connection; when unset it is built from the owner's
#                           URL with the restricted role's name and password swapped in
#   CORS_ORIGIN             when unset, PUBLIC_WEBAPP_URL: the browser calls from there
#
# The owner's URL is removed from the API's environment before it starts. The two-role
# split (ADR-0009) only holds while the application cannot see the owner's credentials.
set -eu

: "${MIGRATION_DATABASE_URL:?MIGRATION_DATABASE_URL is required}"
: "${APP_DB_ROLE:?APP_DB_ROLE is required}"
: "${APP_DB_PASSWORD:?APP_DB_PASSWORD is required}"

if [ -z "${DATABASE_URL:-}" ]; then
  DATABASE_URL=$(node -e '
    const url = new URL(process.env.MIGRATION_DATABASE_URL);
    url.username = encodeURIComponent(process.env.APP_DB_ROLE);
    url.password = encodeURIComponent(process.env.APP_DB_PASSWORD);
    process.stdout.write(url.href);
  ')
  export DATABASE_URL
fi
export CORS_ORIGIN="${CORS_ORIGIN:-${PUBLIC_WEBAPP_URL:-}}"

npm run migration:run:prod

exec env -u MIGRATION_DATABASE_URL node dist/apps/backend/src/main
