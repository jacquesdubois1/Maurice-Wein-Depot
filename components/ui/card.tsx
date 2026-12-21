import type { ReactNode } from "react";

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-2xl border border-line bg-surface p-5 shadow-card ${className}`}
    >
      {children}
    </section>
  );
}

/**
 * Titel einer Seite. `className` setzt den Abstand nach unten: Standard 20 px, enger,
 * wenn direkt darunter eine Zeile steht, die zum Titel gehört.
 */
export function PageTitle({
  children,
  className = "mb-5",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <h1 className={`font-serif text-3xl font-medium text-ink ${className}`}>
      {children}
    </h1>
  );
}

/** Leise Überschrift eines Abschnitts: Sie steht näher bei ihrem Inhalt als beim Rand. */
export function CardTitle({ children }: { children: ReactNode }) {
  return <h2 className="mb-1 font-medium text-ink-muted">{children}</h2>;
}
