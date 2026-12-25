// Eigene, schlichte Linien-Symbole. Bewusst ohne Icon-Bibliothek.
// Ein Mass für alle: 24 × 24 px (size-6), Strich 1.75, Farbe des Textes daneben.
// Symbole stehen nie allein: Daneben steht immer ein Wort.

import type { SVGProps } from "react";

type IconProps = Omit<SVGProps<SVGSVGElement>, "children">;

/**
 * Die vier Symbole der Tab-Leiste gibt es auch getönt: Der aktive Tab unterscheidet sich so
 * nicht nur durch die Farbe. Die Tönung ist die Strichfarbe, stark aufgehellt.
 */
type TabIconProps = IconProps & { filled?: boolean };

function tint(filled: boolean) {
  return filled ? { fill: "currentColor", fillOpacity: 0.2 } : {};
}

function Icon({ children, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

/** Weinflasche – Keller */
export function BottleIcon({ filled = false, ...props }: TabIconProps) {
  return (
    <Icon {...props}>
      <path {...tint(filled)} d="M10.25 2h3.5v5.6c0 1.9 3 2.5 3 5.9V20a1.5 1.5 0 0 1-1.5 1.5h-6.5a1.5 1.5 0 0 1-1.5-1.5v-6.5c0-3.4 3-4 3-5.9z" />
      <path d="M10.25 5.2h3.5" />
      <path d="M7.25 15h9.5" />
    </Icon>
  );
}

/** Lesezeichen – Merkliste */
export function BookmarkIcon({ filled = false, ...props }: TabIconProps) {
  return (
    <Icon {...props}>
      <path {...tint(filled)} d="M7 3h10a1 1 0 0 1 1 1v17l-6-4.3L6 21V4a1 1 0 0 1 1-1z" />
    </Icon>
  );
}

/** Weinglas – Glas-Finder */
export function GlassIcon({ filled = false, ...props }: TabIconProps) {
  return (
    <Icon {...props}>
      <path {...tint(filled)} d="M7.6 2.5h8.8c.7 2.6 1.1 4.6 1.1 6.3a5.5 5.5 0 0 1-11 0c0-1.7.4-3.7 1.1-6.3z" />
      <path d="M6.6 8.5h10.8" />
      <path d="M12 14.3v7.2" />
      <path d="M8 21.5h8" />
    </Icon>
  );
}

/** Zahnrad – Einstellungen */
export function GearIcon({ filled = false, ...props }: TabIconProps) {
  return (
    <Icon {...props}>
      <path {...tint(filled)} d="M10.34 5.1L10.61 2.7L13.39 2.7L13.66 5.1A7.1 7.1 0 0 1 15.71 5.95L17.59 4.44L19.56 6.41L18.05 8.29A7.1 7.1 0 0 1 18.9 10.34L21.3 10.61L21.3 13.39L18.9 13.66A7.1 7.1 0 0 1 18.05 15.71L19.56 17.59L17.59 19.56L15.71 18.05A7.1 7.1 0 0 1 13.66 18.9L13.39 21.3L10.61 21.3L10.34 18.9A7.1 7.1 0 0 1 8.29 18.05L6.41 19.56L4.44 17.59L5.95 15.71A7.1 7.1 0 0 1 5.1 13.66L2.7 13.39L2.7 10.61L5.1 10.34A7.1 7.1 0 0 1 5.95 8.29L4.44 6.41L6.41 4.44L8.29 5.95A7.1 7.1 0 0 1 10.34 5.1Z" />
      <circle cx="12" cy="12" r="2.8" />
    </Icon>
  );
}

/** Ausrufezeichen im Kreis – Fehler */
export function AlertIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 7v6" />
      <path d="M12 16.9v.1" />
    </Icon>
  );
}

/** «i» im Kreis – Hinweis */
export function InfoIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 11v6" />
      <path d="M12 7v.1" />
    </Icon>
  );
}

/** Drehender Kreis – «bitte warten» */
export function SpinnerIcon({ className = "", ...props }: IconProps) {
  return (
    <Icon className={`animate-spin ${className}`} {...props}>
      <circle cx="12" cy="12" r="9" opacity="0.3" />
      <path d="M21 12a9 9 0 0 0-9-9" />
    </Icon>
  );
}

/** Plus – dazulegen, hinzufügen */
export function PlusIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </Icon>
  );
}

/** Minus – entnehmen */
export function MinusIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 12h14" />
    </Icon>
  );
}

/** Winkel nach unten – auf- und zuklappen */
export function ChevronDownIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M6 9l6 6 6-6" />
    </Icon>
  );
}

/** Stern – Bewertung. `filled`: vergebener Stern. */
export function StarIcon({ filled = false, ...props }: IconProps & { filled?: boolean }) {
  return (
    <Icon fill={filled ? "currentColor" : "none"} {...props}>
      <path d="M12 3.3l2.6 5.5 6 .8-4.4 4.2 1.1 6L12 16.9l-5.3 2.9 1.1-6-4.4-4.2 6-.8z" />
    </Icon>
  );
}

/** Kamera – Etikett fotografieren */
export function CameraIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 7.5h3l1.5-2.5h7L17 7.5h3a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 18V9A1.5 1.5 0 0 1 4 7.5z" />
      <circle cx="12" cy="13.2" r="3.6" />
    </Icon>
  );
}

/** Bild – Foto aus der Galerie */
export function PictureIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="3" y="4" width="18" height="16" rx="1.5" />
      <circle cx="8.5" cy="9.5" r="1.6" />
      <path d="M3.5 17.5l5-5 4 4 2.5-2.5 5.5 5.5" />
    </Icon>
  );
}

/** Uhr – Trinkreife */
export function ClockIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 6.5V12l3.5 2.2" />
    </Icon>
  );
}

/** Pfeil aus dem Kasten – der Link öffnet eine andere Seite oder App */
export function ExternalIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M13 5h6v6" />
      <path d="M19 5l-8.5 8.5" />
      <path d="M17.5 14.5V18a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 18V8A1.5 1.5 0 0 1 6 6.5h3.5" />
    </Icon>
  );
}

/** Winkel nach rechts – die Zeile führt weiter */
export function ChevronLeftIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m14.5 5-7 7 7 7" />
    </Icon>
  );
}

export function ChevronRightIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M9 6l6 6-6 6" />
    </Icon>
  );
}

/** Pfeil nach unten in die Ablage – Datei herunterladen */
export function SearchIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </Icon>
  );
}

export function DownloadIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 4v11" />
      <path d="M7.5 10.5L12 15l4.5-4.5" />
      <path d="M4.5 19.5h15" />
    </Icon>
  );
}
