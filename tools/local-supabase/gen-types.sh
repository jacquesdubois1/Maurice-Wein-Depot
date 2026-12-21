#!/usr/bin/env bash
# Erzeugt lib/supabase/database.types.ts aus der laufenden lokalen Datenbank.
# Gleicher Generator wie «supabase gen types typescript», nur ohne Docker.
# Nach jeder Änderung an supabase/schema.sql ausführen:
#
#   tools/local-supabase/start.sh && tools/local-supabase/gen-types.sh
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
# shellcheck source=tools/local-supabase/config.sh
source "$HERE/config.sh"

PGMETA_DIR="$STACK_HOME/pgmeta"
SERVER="$PGMETA_DIR/node_modules/@supabase/postgres-meta/dist/server/server.js"
if [[ ! -f "$SERVER" ]]; then
  echo "Lade @supabase/postgres-meta v$PGMETA_VERSION …"
  mkdir -p "$PGMETA_DIR"
  (
    cd "$PGMETA_DIR"
    [[ -f package.json ]] || npm init -y >/dev/null
    npm install --silent --no-audit --no-fund "@supabase/postgres-meta@$PGMETA_VERSION"
  )
fi

OUT="$ROOT/lib/supabase/database.types.ts"
TMP="$(mktemp)"
trap 'rm -f "$TMP"' EXIT

PG_META_GENERATE_TYPES=typescript \
PG_META_GENERATE_TYPES_INCLUDED_SCHEMAS=public \
PG_META_DB_URL="postgres://supabase_admin:postgres@127.0.0.1:$DB_PORT/postgres" \
  node "$SERVER" > "$TMP" 2> "$STACK_HOME/logs/gen-types.log"

if ! grep -q "export type Database" "$TMP"; then
  echo "Typen konnten nicht erzeugt werden. Log: $STACK_HOME/logs/gen-types.log" >&2
  exit 1
fi

mkdir -p "$(dirname "$OUT")"
{
  echo "// Automatisch erzeugt aus supabase/schema.sql – nicht von Hand ändern."
  echo "// Neu erzeugen: tools/local-supabase/gen-types.sh"
  cat "$TMP"
} > "$OUT"
echo "Geschrieben: ${OUT#"$ROOT"/}"
