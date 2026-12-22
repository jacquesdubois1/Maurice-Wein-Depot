import type { ComponentProps } from "react";

type Variant = "primary" | "secondary" | "danger";

// Alle Knöpfe sind mindestens 56 px hoch (Vorgabe: mindestens 48 px).
// Rund wie Glas: 28 px Ecken sind bei einer Zeile ein Halbkreis und bleiben ruhig, wenn
// ein langes Wort umbricht. Was beim Antippen passiert, steht bei `press` in globals.css.
const BASE =
  "inline-flex min-h-14 select-none items-center justify-center gap-2 press rounded-[1.75rem] px-5 py-2 text-center text-lg font-medium disabled:cursor-not-allowed";

const VARIANTS: Record<Variant, string> = {
  // Der eine Hauptknopf eines Bildschirms: rotes Glas. Beschäftigt: dunkles Rot, flach.
  primary:
    "red-glass text-white [--press-light:rgb(255_255_255/0.4)] disabled:bg-brand-strong disabled:bg-none disabled:shadow-none",
  secondary: "clear-glass border border-line-strong text-ink",
  // Löschen ist nie gefüllt: So bleibt es neben dem roten Hauptknopf unverwechselbar.
  danger: "clear-glass border border-danger text-danger",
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
