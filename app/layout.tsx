import type { Metadata, Viewport } from "next";
import { Open_Sans, Source_Serif_4 } from "next/font/google";

import { ServiceWorker, TapFeedback } from "@/components/app-life";
import { TEXT_SIZE_SCRIPT } from "@/lib/text-size";

import "./globals.css";

// Die Schriften werden beim Bauen heruntergeladen und von der App selbst
// ausgeliefert – der Browser fragt nie bei Google an.
const openSans = Open_Sans({
  subsets: ["latin"],
  // Schmale Schnittbreite für die Tab-Leiste (font-stretch).
  axes: ["wdth"],
  variable: "--font-open-sans",
});

const sourceSerif = Source_Serif_4({
  subsets: ["latin"],
  variable: "--font-source-serif",
});

export const metadata: Metadata = {
  title: {
    default: "Maurice Wein-Depot",
    template: "%s · Maurice Wein-Depot",
  },
  description: "Weinkeller, Glas-Empfehlung und Merkliste",
  applicationName: "Maurice Wein-Depot",
  // Private App: nicht in Suchmaschinen aufnehmen.
  robots: { index: false, follow: false },
  // Jahrgänge und Preise sind keine Telefonnummern.
  formatDetection: { telephone: false, date: false, address: false, email: false },
  // Auf dem iPhone als installierte App: eigener Name unter dem Icon. Die Statusleiste
  // liegt über dem roten Band («black-translucent»: weisse Schrift, Inhalt bis ganz oben);
  // den Platz dafür hält das Band selbst frei (env(safe-area-inset-top)).
  appleWebApp: { capable: true, title: "Wein-Depot", statusBarStyle: "black-translucent" },
};

// Smartphone zuerst: Breite des Geräts, Zoomen mit zwei Fingern bleibt erlaubt.
export const viewport: Viewport = {
  // Färbt die Leiste des Browsers bzw. die Statusleiste im Rot der App.
  themeColor: "#f40009",
  // «only light»: Steht das Handy im Dunkelmodus, färbt Chrome die App nicht
  // eigenmächtig um – Kontraste und Farben bleiben wie gestaltet.
  colorScheme: "only light",
  // Inhalt bis unter Statusleiste und Gestenbalken; Abstände über env(safe-area-inset-*).
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: Das Skript im <head> setzt bei «Gross» ein Attribut am
    // <html>, bevor React die Seite übernimmt (lib/text-size.ts).
    <html
      lang="de-CH"
      className={`${openSans.variable} ${sourceSerif.variable} antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: TEXT_SIZE_SCRIPT }} />
      </head>
      <body className="min-h-dvh font-sans">
        {children}
        <ServiceWorker />
        <TapFeedback />
      </body>
    </html>
  );
}
