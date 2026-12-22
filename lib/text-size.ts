// Schriftgrösse: Die App ist für zwei Handys gebaut. «Normal» ist die Grösse, die auf dem
// Handy üblich ist (rund 17 px Schrift, 45 px hohe Schaltflächen); «Gross» ist die Grösse
// aus der Spezifikation (18 px, 48 px) für alle, die es grösser brauchen. Die Wahl gilt
// pro Gerät und liegt im Speicher des Browsers – nicht im Konto, weil sich Vater und Sohn
// das Konto teilen. Die Grössen selbst stehen in app/globals.css.

export type TextSize = "normal" | "gross";

export const TEXT_SIZE_KEY = "maurice-wein-depot:schrift";

export function readTextSize(stored: string | null | undefined): TextSize {
  return stored === "gross" ? "gross" : "normal";
}

/**
 * Läuft im <head>, bevor der Browser etwas zeichnet (siehe Next-Doku «Preventing flash
 * before hydration»): Sonst erschiene die Seite zuerst normal und spränge dann auf gross.
 */
export const TEXT_SIZE_SCRIPT = `(function(){try{if(localStorage.getItem(${JSON.stringify(TEXT_SIZE_KEY)})==="gross")document.documentElement.setAttribute("data-text","gross")}catch(e){}})()`;
