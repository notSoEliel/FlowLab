#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

# Compose reuses its named PostgreSQL volume. Never replace a configured password.
if [[ ! -f .env && -z "${FLOWLAB_DB_PASSWORD:-}" ]]; then
  umask 077
  database_password="$(openssl rand -hex 32)"
  (
    set -o noclobber
    printf 'FLOWLAB_DB_PASSWORD=%s\n' "$database_password" > .env
  )
fi

exec docker compose up --build --wait "$@"
