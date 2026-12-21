# Lokale Testumgebung ohne Docker

Ersatz für `supabase start`, wenn Docker nicht zur Verfügung steht (z. B. in einem Cloud-Container).
Läuft auf Linux mit Root-Rechten und startet:

- PostgreSQL 16 (eigener Cluster `weindepot`, Port 54322)
- Supabase Auth (GoTrue) und PostgREST als fertige Programme von GitHub
- ein kleines Gateway auf Port 54321, das sich wie die Supabase-URL verhält (`/auth/v1`, `/rest/v1`)

Programme, Logs und Daten liegen ausserhalb des Projekts unter `~/.cache/maurice-wein-depot/`
(änderbar mit `LOCAL_SUPABASE_HOME`).

```bash
tools/local-supabase/start.sh                 # starten; spielt supabase/schema.sql ein
tools/local-supabase/start.sh --reset         # Datenbank verwerfen und neu aufbauen
tools/local-supabase/create-user.sh test@example.com nur-lokal-zum-testen
node tools/local-supabase/check.mjs           # Rechte, RLS, Standard-Lagerorte prüfen
tools/local-supabase/gen-types.sh             # lib/supabase/database.types.ts neu erzeugen
tools/local-supabase/stop.sh
```

`start.sh` schreibt die Werte für `.env.local` nach `$LOCAL_SUPABASE_HOME/env`.

## Grenzen

- **Kein Storage-Dienst.** `storage-stub.sql` bildet nur die Tabellen nach, damit der Storage-Teil von
  `schema.sql` (Bucket und Rechte) geprüft werden kann. Hochladen und signierte URLs lassen sich hier
  nicht testen – dafür braucht es ein echtes Supabase-Projekt oder `supabase start` mit Docker.
- Die Schlüssel sind alte JWT-Schlüssel mit festem Test-Geheimnis, keine `sb_publishable_…`-Schlüssel.
  Für die App macht das keinen Unterschied.
- Wer Docker hat, nimmt besser die offizielle Supabase-CLI.
