#!/usr/bin/env bash
# Throwaway local Postgres for development on port 5544. Data lives in backend/pgdata (git-ignored).
set -euo pipefail
export LC_ALL=C LANG=C
cd "$(dirname "$0")/.."
PGBIN="${PGBIN:-/opt/homebrew/opt/postgresql@16/bin}"
DATA="$PWD/pgdata"
if [ ! -d "$DATA" ]; then
  "$PGBIN/initdb" -D "$DATA" -U bioone --locale=C --encoding=UTF8 --auth=scram-sha-256 --pwfile=<(echo bioone_dev) >/dev/null
fi
"$PGBIN/pg_ctl" -D "$DATA" -o "-p 5544 -k /tmp" -l "$DATA/server.log" start || true
sleep 1
PGPASSWORD=bioone_dev "$PGBIN/createdb" -h localhost -p 5544 -U bioone bioone 2>/dev/null || true
echo "ready: postgresql://bioone:bioone_dev@localhost:5544/bioone"
