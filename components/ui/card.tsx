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

/** Leise Überschrift eines Abschnitts: Sie steht näher bei ihrem Inhalt als beim Rand. */
export function CardTitle({ children }: { children: ReactNode }) {
  return <h2 className="mb-1 font-medium text-ink-muted">{children}</h2>;
}
