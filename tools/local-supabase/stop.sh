#!/usr/bin/env bash
# Stoppt die lokale Supabase-Ersatzumgebung (Daten bleiben erhalten).
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=tools/local-supabase/config.sh
source "$HERE/config.sh"

for name in gateway storage postgrest auth; do
  pidfile="$STACK_HOME/run/$name.pid"
  if [[ -f "$pidfile" ]]; then
    pid="$(cat "$pidfile")"
    if is_running "$pid"; then
      kill "$pid"
      # Warten, bis der Dienst wirklich beendet ist, sonst ist sein Port noch belegt.
      for _ in $(seq 1 50); do
        is_running "$pid" || break
        sleep 0.2
      done
      if is_running "$pid"; then kill -9 "$pid" 2>/dev/null || true; fi
    fi
    rm -f "$pidfile"
  fi
done

if pg_lsclusters -h 2>/dev/null | awk '{print $2, $4}' | grep -qx "$PG_CLUSTER online"; then
  pg_ctlcluster "$PG_VERSION" "$PG_CLUSTER" stop
fi
echo "Lokale Supabase-Umgebung gestoppt."
