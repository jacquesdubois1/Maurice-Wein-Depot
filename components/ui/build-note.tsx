/**
 * Platzhalter während des Aufbaus: sagt offen, was noch fehlt.
 * Eine leise Zeile am Ende der Seite. Wird mit der jeweiligen Bauphase entfernt.
 */
export function BuildNote({
  phase,
  what,
  plural = false,
}: {
  phase: number;
  what: string;
  /** Mehrere Dinge aufgezählt: «… folgen» statt «… folgt». */
  plural?: boolean;
}) {
  return (
    <p className="text-ink-muted">
      {what} {plural ? "folgen" : "folgt"} in Bauphase {phase}
    </p>
  );
}
