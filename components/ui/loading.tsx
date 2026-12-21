import { SpinnerIcon } from "@/components/icons";

/**
 * Sichtbarer Ladezustand mit Text – nie nur ein leerer Bildschirm.
 * Erscheint leicht verzögert, damit bei schnellen Antworten nichts aufblitzt.
 * `rows` hält den Platz für die erwartete Anzahl Zeilen frei, damit die Seite
 * beim Eintreffen der Daten nicht springt.
 */
export function Loading({
  label = "Wird geladen …",
  rows = 1,
}: {
  label?: string;
  rows?: number;
}) {
  return (
    <div style={{ minHeight: `${rows * 3}rem` }}>
      <p
        role="status"
        className="flex min-h-12 animate-appear-late items-center gap-3 text-ink-muted"
      >
        <SpinnerIcon className="size-6 shrink-0" />
        {label}
      </p>
    </div>
  );
}
