# Maurice Wein-Depot

Mobile Web-App für den eigenen Weinkeller: Etikett fotografieren und erfassen, zu jedem Wein das
passende Riedel-Glas finden, unterwegs entdeckte Weine auf die Merkliste setzen.

**Stand:** im Aufbau. Fertig sind Phase 1 (Projekt, Datenbank-Schema, Login, Standard-Lagerorte) und
Phase 2 (Glas-Empfehlung als geprüfte Logik in `lib/glasses.ts`, noch ohne Oberfläche).
Die vollständige Anleitung zum Einrichten von Supabase, Gemini und Vercel sowie zur Installation auf
dem Handy folgt mit Phase 7. Spezifikation: [`docs/SPEC.md`](docs/SPEC.md), Arbeitsregeln und
Phasenplan: [`CLAUDE.md`](CLAUDE.md).

## Lokal starten

Voraussetzung: Node.js 22 oder neuer.

```bash
npm install
cp .env.example .env.local      # Werte eintragen, siehe Kommentare in der Datei
npm run dev
```

Die Datenbank kommt aus `supabase/schema.sql`: im Supabase-Dashboard unter «SQL Editor» einfügen und
ausführen (die Datei lässt sich beliebig oft ausführen). Das Konto wird im Dashboard angelegt; eine
Registrierung gibt es in der App nicht.

Ohne Supabase-Projekt lässt sich mit der lokalen Testumgebung arbeiten:
[`tools/local-supabase/README.md`](tools/local-supabase/README.md).

## Prüfen

```bash
npm run check      # Typecheck, Lint, Tests und Build
```
