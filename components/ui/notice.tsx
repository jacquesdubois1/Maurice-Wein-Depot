import type { ReactNode } from "react";

import { AlertIcon, InfoIcon } from "@/components/icons";

/**
 * Hinweis- oder Fehlerkasten mit Symbol und Klartext.
 * Ruhig gehalten: eine Fläche mit Haarlinie, kein Farbstrich am Rand.
 */
export function Notice({
  tone = "info",
  children,
  className = "",
}: {
  tone?: "info" | "error";
  children: ReactNode;
  className?: string;
}) {
  const isError = tone === "error";
  const Icon = isError ? AlertIcon : InfoIcon;
  return (
    <div
      role={isError ? "alert" : "status"}
      className={`flex gap-3 rounded-xl border px-4 py-3 ${
        isError
          ? "border-danger/25 bg-danger-soft text-danger"
          : "border-line bg-raised text-ink"
      } ${className}`}
    >
      {/* h-7: Der Kasten des Symbols ist so hoch wie eine Textzeile (28 px). Das
          24-px-Symbol sitzt darin mittig und damit auf der Mitte der ersten Zeile. */}
      <Icon
        className={`h-7 w-6 shrink-0 ${isError ? "" : "text-ink-muted"}`}
      />
      <div className={`min-w-0 ${isError ? "font-medium" : ""}`}>{children}</div>
    </div>
  );
}
