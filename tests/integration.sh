#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
project=approvals-check-$$
dc() { docker compose -p "$project" -f tests/compose.yaml "$@"; }
sql() { dc exec -T fixture-db psql -v ON_ERROR_STOP=1 -1 -q -U postgres -d fixture; }
trap 'dc down -v --remove-orphans' EXIT
dc build app
dc up -d --wait fixture-db
sql < tests/fixture.sql
sql < schema.sql
dc run --rm app node team-integration-test.mjs
dc up -d app
dc exec -T app node -e 'fetch("http://127.0.0.1:4191/_approvals/groups.js",{signal:AbortSignal.timeout(3000)}).then(r=>process.exit(r.ok?0:1))' || {
  sleep 2
  dc exec -T app node -e 'fetch("http://127.0.0.1:4191/_approvals/groups.js").then(r=>process.exit(r.ok?0:1))'
}
sql < disable.sql
