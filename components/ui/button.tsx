import type { ComponentProps } from "react";

type Variant = "primary" | "secondary" | "danger";

// Alle Knöpfe sind mindestens 56 px hoch (Vorgabe: mindestens 48 px).
// Beim Drücken wechselt die Fläche und der Knopf gibt eine Spur nach.
const BASE =
  "inline-flex min-h-14 select-none items-center justify-center gap-2 rounded-xl px-5 py-2 text-center text-lg font-medium transition-[background-color,border-color,color,scale] motion-safe:active:scale-[0.98] disabled:cursor-not-allowed";

const VARIANTS: Record<Variant, string> = {
  // Der eine Hauptknopf eines Bildschirms: Tinte, keine zweite Farbe neben dem Rot.
  primary: "bg-ink text-white active:bg-ink-soft disabled:bg-ink-soft",
  secondary: "border border-line-strong bg-surface text-ink active:bg-raised",
  danger: "border border-danger bg-surface text-danger active:bg-danger-soft",
};

/** Klassen für Knöpfe – auch für Links, die wie Knöpfe aussehen sollen. */
export function buttonClass(variant: Variant = "primary", extra = ""): string {
  return `${BASE} ${VARIANTS[variant]} ${extra}`.trim();
}

export function Button({
  variant = "primary",
  className = "",
  type = "button",
  ...props
}: ComponentProps<"button"> & { variant?: Variant }) {
  return (
    <button
      type={type}
      className={buttonClass(variant, className)}
      {...props}
    />
  );
}
