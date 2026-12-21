#!/usr/bin/env bash
# Startet eine lokale Supabase-Ersatzumgebung ohne Docker:
# Postgres + Supabase Auth (GoTrue) + PostgREST hinter einem kleinen Gateway,
# dazu ein Stellvertreter für den Storage-Dienst (storage.mjs).
# Gedacht für Linux-Umgebungen mit Root-Rechten (z. B. Cloud-Container).
#
#   tools/local-supabase/start.sh           starten (legt beim ersten Mal alles an)
#   tools/local-supabase/start.sh --reset   Datenbank verwerfen und neu aufbauen
#
# Danach: Werte aus der Ausgabe in .env.local übernehmen.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
# shellcheck source=tools/local-supabase/config.sh
source "$HERE/config.sh"

if [[ "${1:-}" == "--reset" ]]; then
  "$HERE/stop.sh" || true
  if pg_lsclusters -h 2>/dev/null | awk '{print $2}' | grep -qx "$PG_CLUSTER"; then
    pg_dropcluster --stop "$PG_VERSION" "$PG_CLUSTER"
  fi
  # Die Fotos gehören zur Datenbank: mit ihr verwerfen.
  rm -rf "$STACK_HOME/storage"
fi

mkdir -p "$STACK_HOME/bin" "$STACK_HOME/logs" "$STACK_HOME/run"

# --- 1. Postgres ---------------------------------------------------------
if ! command -v pg_createcluster >/dev/null; then
  echo "Installiere PostgreSQL $PG_VERSION …"
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "postgresql-$PG_VERSION" >/dev/null
fi

fresh_cluster=0
if ! pg_lsclusters -h | awk '{print $2}' | grep -qx "$PG_CLUSTER"; then
  pg_createcluster "$PG_VERSION" "$PG_CLUSTER" --port "$DB_PORT" >/dev/null
  fresh_cluster=1
fi
if ! pg_isready -q -h 127.0.0.1 -p "$DB_PORT"; then
  pg_ctlcluster "$PG_VERSION" "$PG_CLUSTER" start
fi
for _ in $(seq 1 30); do
  pg_isready -q -h 127.0.0.1 -p "$DB_PORT" && break
  sleep 0.5
done

psql_admin() {
  runuser -u postgres -- psql -p "$DB_PORT" -d postgres -v ON_ERROR_STOP=1 -q "$@"
}

if [[ "$fresh_cluster" == 1 ]]; then
  psql_admin < "$HERE/bootstrap.sql"
  psql_admin < "$HERE/storage-stub.sql"
fi

# --- 2. Binaries ---------------------------------------------------------
if [[ ! -x "$STACK_HOME/bin/auth/auth" ]]; then
  echo "Lade Supabase Auth v$AUTH_VERSION …"
  mkdir -p "$STACK_HOME/bin/auth"
  curl -fsSL "https://github.com/supabase/auth/releases/download/v$AUTH_VERSION/auth-v$AUTH_VERSION-x86.tar.gz" \
    | tar -xz -C "$STACK_HOME/bin/auth"
fi
if [[ ! -x "$STACK_HOME/bin/postgrest/postgrest" ]]; then
  echo "Lade PostgREST v$POSTGREST_VERSION …"
  mkdir -p "$STACK_HOME/bin/postgrest"
  curl -fsSL "https://github.com/PostgREST/postgrest/releases/download/v$POSTGREST_VERSION/postgrest-v$POSTGREST_VERSION-linux-static-x86-64.tar.xz" \
    | tar -xJ -C "$STACK_HOME/bin/postgrest"
fi

start_service() {
  local name="$1"
  shift
  local pidfile="$STACK_HOME/run/$name.pid"
  if [[ -f "$pidfile" ]] && is_running "$(cat "$pidfile")"; then
    return
  fi
  nohup "$@" > "$STACK_HOME/logs/$name.log" 2>&1 &
  echo $! > "$pidfile"
}

wait_for() {
  local name="$1" url="$2"
  for _ in $(seq 1 60); do
    if curl -fsS -o /dev/null "$url" 2>/dev/null; then
      return
    fi
    sleep 0.5
  done
  echo "Dienst '$name' antwortet nicht. Log: $STACK_HOME/logs/$name.log" >&2
  tail -n 20 "$STACK_HOME/logs/$name.log" >&2 || true
  exit 1
}

# --- 3. Auth -------------------------------------------------------------
(
  cd "$STACK_HOME/bin/auth"
  export GOTRUE_API_HOST=127.0.0.1
  export GOTRUE_API_PORT="$AUTH_PORT"
  export PORT="$AUTH_PORT"
  export API_EXTERNAL_URL="http://127.0.0.1:$API_PORT/auth/v1"
  export GOTRUE_SITE_URL="http://localhost:3000"
  export GOTRUE_DB_DRIVER=postgres
  export GOTRUE_DB_DATABASE_URL="postgres://supabase_auth_admin:postgres@127.0.0.1:$DB_PORT/postgres"
  export DATABASE_URL="$GOTRUE_DB_DATABASE_URL"
  export GOTRUE_DB_NAMESPACE=auth
  export GOTRUE_JWT_SECRET="$JWT_SECRET"
  export GOTRUE_JWT_EXP="${JWT_EXP:-3600}"
  export GOTRUE_JWT_AUD=authenticated
  export GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated
  export GOTRUE_JWT_ADMIN_ROLES=service_role
  # Wie im echten Projekt: keine Selbst-Registrierung.
  export GOTRUE_DISABLE_SIGNUP=true
  export GOTRUE_EXTERNAL_EMAIL_ENABLED=true
  export GOTRUE_MAILER_AUTOCONFIRM=true
  export GOTRUE_EXTERNAL_ANONYMOUS_USERS_ENABLED=false
  start_service auth ./auth
)
wait_for auth "http://127.0.0.1:$AUTH_PORT/health"

# --- 4. Schema der App ---------------------------------------------------
# Wie im SQL-Editor von Supabase: die ganze Datei, mehrfach ausführbar.
psql_admin < "$ROOT/supabase/schema.sql"

# --- 5. PostgREST --------------------------------------------------------
(
  export PGRST_DB_URI="postgres://authenticator:postgres@127.0.0.1:$DB_PORT/postgres"
  export PGRST_DB_SCHEMAS=public
  export PGRST_DB_EXTRA_SEARCH_PATH=public,extensions
  export PGRST_DB_ANON_ROLE=anon
  export PGRST_DB_MAX_ROWS=1000
  export PGRST_JWT_SECRET="$JWT_SECRET"
  export PGRST_SERVER_HOST=127.0.0.1
  export PGRST_SERVER_PORT="$REST_PORT"
  start_service postgrest "$STACK_HOME/bin/postgrest/postgrest"
)
wait_for postgrest "http://127.0.0.1:$REST_PORT/"
# Schema-Cache neu laden, falls PostgREST schon lief.
psql_admin -c "notify pgrst, 'reload schema'" >/dev/null

# --- 6. Storage (Stellvertreter) -----------------------------------------
# Kein echter Storage-Dienst: storage.mjs kann nur, was die App braucht, lässt
# aber wie das Original die Datenbank entscheiden, wer was darf.
(
  export STORAGE_PORT JWT_SECRET
  export STORAGE_DB_URL="postgres://supabase_admin:postgres@127.0.0.1:$DB_PORT/postgres"
  export STORAGE_DIR="$STACK_HOME/storage"
  start_service storage node "$HERE/storage.mjs"
)
wait_for storage "http://127.0.0.1:$STORAGE_PORT/status"

# --- 7. Gateway ----------------------------------------------------------
(
  export API_PORT AUTH_PORT REST_PORT STORAGE_PORT
  start_service gateway node "$HERE/gateway.mjs"
)
wait_for gateway "http://127.0.0.1:$API_PORT/auth/v1/health"

ANON_KEY="$(node "$HERE/keys.mjs" "$JWT_SECRET" anon)"
SERVICE_KEY="$(node "$HERE/keys.mjs" "$JWT_SECRET" service_role)"
cat > "$STACK_HOME/env" <<EOF
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:$API_PORT
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$ANON_KEY
LOCAL_SUPABASE_SERVICE_KEY=$SERVICE_KEY
LOCAL_SUPABASE_DB_URL=postgres://supabase_admin:postgres@127.0.0.1:$DB_PORT/postgres
EOF

echo
echo "Lokale Supabase-Umgebung läuft."
echo "  API:        http://127.0.0.1:$API_PORT"
echo "  Datenbank:  Port $DB_PORT (psql: runuser -u postgres -- psql -p $DB_PORT)"
echo "  Logs:       $STACK_HOME/logs"
echo "  Werte für .env.local: $STACK_HOME/env"
