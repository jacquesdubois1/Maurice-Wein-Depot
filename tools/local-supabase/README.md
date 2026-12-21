# Lokale Testumgebung ohne Docker

Ersatz für `supabase start`, wenn Docker nicht zur Verfügung steht (z. B. in einem Cloud-Container).
Läuft auf Linux mit Root-Rechten und startet:

- PostgreSQL 16 (eigener Cluster `weindepot`, Port 54322)
- Supabase Auth (GoTrue) und PostgREST als fertige Programme von GitHub
- einen Stellvertreter für den Storage-Dienst (`storage.mjs`, Port 54332) – siehe «Grenzen»
- ein kleines Gateway auf Port 54321, das sich wie die Supabase-URL verhält (`/auth/v1`, `/rest/v1`,
  `/storage/v1`)

Programme, Logs und Daten liegen ausserhalb des Projekts unter `~/.cache/maurice-wein-depot/`
(änderbar mit `LOCAL_SUPABASE_HOME`).

```bash
tools/local-supabase/start.sh                 # starten; spielt supabase/schema.sql ein
tools/local-supabase/start.sh --reset         # Datenbank verwerfen und neu aufbauen
tools/local-supabase/create-user.sh test@example.com nur-lokal-zum-testen
node tools/local-supabase/check.mjs           # 86 Prüfungen: Rechte, RLS, Lagerorte, Wein und Bestand, Fotos, Tageslimit
npm run seed                                  # Beispieldaten: keller@example.com mit elf Weinen
npm run seed -- --reset                       # … vorher alle Weine und Regeln dieses Kontos löschen
tools/local-supabase/gen-types.sh             # lib/supabase/database.types.ts neu erzeugen
tools/local-supabase/stop.sh
```

`start.sh` schreibt die Werte für `.env.local` nach `$LOCAL_SUPABASE_HOME/env`.

## Beispieldaten

`seed.mjs` (SPEC §10) legt das Konto `keller@example.com` an (Passwort `nur-lokal-zum-testen`,
änderbar mit `SEED_EMAIL` und `SEED_PASSWORD`) und füllt es mit elf Weinen: alle Farben, Schaumwein
und Süsswein, beide Lagerorte, ein Geschenk, ein ausgetrunkener Wein. Das Glas rechnet dieselbe
Logik aus wie die App (`lib/glasses.ts`). Vier Weine haben eine von Hand geschriebene Wein-Info mit
Trinkfenster; die Jahre hängen am laufenden Jahr, damit immer alle drei Stufen der Trinkreife
vorkommen. Fotos haben die Beispielweine keine. Hat das Konto schon Weine, ändert das Skript nichts.

`local.mjs` ist der gemeinsame Zugang für `seed.mjs` und die Prüfläufe unter `tools/browser-checks/`:
Konto anlegen oder anmelden, Standard-Lagerorte holen, Konto leeren (Weine, Regeln, Fotos). Dazu
für `phase4.mjs` der direkte Weg in die Datenbank (`sql`): Fotos im Storage zählen und den Zähler
des Tageslimits stellen. Es liest die Werte aus
`$LOCAL_SUPABASE_HOME/env` und weigert sich, mit einer Adresse ausserhalb des eigenen Rechners
zu arbeiten – ein echtes Projekt lässt sich damit nicht versehentlich leeren.

## Grenzen

- **Kein echter Storage-Dienst.** `storage.mjs` ist ein Stellvertreter: Er kann genau das, was die
  App braucht (signierte Adressen zum Hochladen und Ansehen, Herunterladen, Löschen), nachgebaut
  nach dem Client `@supabase/storage-js` 2.120. Die Zeilen liegen in `storage.objects`
  (`storage-stub.sql`), die Dateien im Arbeitsverzeichnis; wer was darf, entscheiden wie im echten
  Dienst die Regeln aus `schema.sql`. Ob sich der echte Dienst in jedem Randfall gleich verhält,
  zeigt erst ein echtes Supabase-Projekt oder `supabase start` mit Docker.
- **Keine KI.** Für die Gemini-API gibt es `tools/local-gemini/server.mjs` mit festen Antworten.
- Die Schlüssel sind alte JWT-Schlüssel mit festem Test-Geheimnis, keine `sb_publishable_…`-Schlüssel.
  Für die App macht das keinen Unterschied.
- Wer Docker hat, nimmt besser die offizielle Supabase-CLI.
