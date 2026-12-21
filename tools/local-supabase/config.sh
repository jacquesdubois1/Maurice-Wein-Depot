# Gemeinsame Einstellungen für start.sh, stop.sh und create-user.sh.
# shellcheck shell=bash

# Arbeitsverzeichnis für Binaries, Logs und PID-Dateien (ausserhalb des Repos).
STACK_HOME="${LOCAL_SUPABASE_HOME:-$HOME/.cache/maurice-wein-depot/local-supabase}"

PG_VERSION=16
PG_CLUSTER=weindepot
AUTH_VERSION=2.199.0
POSTGREST_VERSION=16.7
# Nur für gen-types.sh (gleicher Typ-Generator wie «supabase gen types»).
PGMETA_VERSION=1.1.1

API_PORT=54321
DB_PORT=54322
AUTH_PORT=54330
REST_PORT=54331
STORAGE_PORT=54332

# Nur für die lokale Testumgebung. Kein Geheimnis.
JWT_SECRET="lokales-test-geheimnis-mit-mindestens-32-zeichen"

# Läuft der Prozess mit dieser Nummer noch? «kill -0» allein genügt nicht: Ein beendeter
# Prozess, den noch niemand abgeräumt hat (Zombie), gilt dort weiter als vorhanden. In
# Cloud-Containern kann das einige Sekunden dauern – start.sh hielte den Dienst dann für
# laufend und würde ihn nicht neu starten.
is_running() {
  local pid="$1"
  kill -0 "$pid" 2>/dev/null || return 1
  ! grep -qs '^State:[[:space:]]*Z' "/proc/$pid/status"
}
