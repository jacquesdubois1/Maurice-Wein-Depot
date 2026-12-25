"use client";

import Image from "next/image";
import { useRef, type ReactNode } from "react";

import { CameraIcon, PictureIcon, SearchIcon, SpinnerIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { scannedTitle, type ScannedWine } from "@/lib/scan";
import { useSettled } from "@/lib/use-settled";

// Die Schritte vor dem Formular (SPEC §6): Foto aufnehmen oder wählen, warten, während
// das Etikett gelesen wird, und bei mehreren Weinen im Bild den richtigen wählen.

/**
 * Knopf, der die Kamera (`camera`) oder die Auswahl der Fotos (`gallery`) öffnet. Ein
 * Tipp zählt erst einen Moment, nachdem der Knopf erschienen ist.
 */
export function PhotoButton({
  source,
  variant = "secondary",
  disabled = false,
  onFile,
  children,
}: {
  source: "camera" | "gallery";
  variant?: "primary" | "secondary";
  disabled?: boolean;
  onFile: (file: File) => void;
  children: ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  const settled = useSettled();
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        // «environment»: die Kamera auf der Rückseite des Handys
        capture={source === "camera" ? "environment" : undefined}
        hidden
        tabIndex={-1}
        aria-hidden="true"
        data-photo-input={source}
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Dasselbe Foto soll sich nochmals wählen lassen.
          event.target.value = "";
          if (file) onFile(file);
        }}
      />
      <Button
        variant={variant}
        className="w-full"
        disabled={disabled}
        onClick={(event) => {
          if (settled(event)) input.current?.click();
        }}
      >
        {children}
      </Button>
    </>
  );
}

/** Erster Schritt beim Erfassen: Etikett fotografieren, Foto wählen oder den Wein eintippen. */
export function ScanStart({
  online,
  onFile,
  onSearch,
}: {
  online: boolean;
  onFile: (file: File) => void;
  /** Ohne Foto: den Wein eintippen und suchen */
  onSearch: () => void;
}) {
  return (
    <div className="space-y-5">
      <p className="text-ink-muted">
        Fotografiere das Etikett. Die App liest die Angaben, und du prüfst sie, bevor du speicherst.
      </p>
      {!online ? (
        <Notice>
          Dein Handy hat gerade keine Verbindung. Ohne Netz kann die App kein Etikett lesen. Du
          kannst die Angaben selbst ausfüllen.
        </Notice>
      ) : null}
      <div className="space-y-3">
        <PhotoButton source="camera" variant="primary" onFile={onFile}>
          <CameraIcon className="size-6" />
          Etikett fotografieren
        </PhotoButton>
        <PhotoButton source="gallery" onFile={onFile}>
          <PictureIcon className="size-6" />
          Aus der Galerie wählen
        </PhotoButton>
        <Button variant="secondary" className="w-full" onClick={onSearch}>
          <SearchIcon className="size-6" />
          Ohne Foto suchen
        </Button>
      </div>
    </div>
  );
}

/** Das Foto wird hochgeladen oder gelesen. Der Knopf darunter führt ohne Warten weiter. */
export function ScanProgress({
  phase,
  preview,
  scanning,
  skipLabel = "Nicht warten und von Hand erfassen",
  onSkip,
}: {
  phase: "uploading" | "reading";
  preview: string;
  /** Wird das Etikett danach gelesen (Erfassen) oder nur das Foto hochgeladen (Bearbeiten)? */
  scanning: boolean;
  /** Der Knopf, während das Etikett gelesen wird */
  skipLabel?: string;
  onSkip: () => void;
}) {
  const settled = useSettled();
  const reading = phase === "reading";
  return (
    <div className="space-y-5">
      {preview ? (
        <div className="relative h-[45dvh] min-h-40 overflow-hidden rounded-2xl border border-line bg-raised">
          <Image src={preview} alt="Dein Foto" fill unoptimized sizes="100vw" className="object-contain" />
        </div>
      ) : null}
      <div role="status">
        <p className="flex gap-3 text-xl font-medium">
          <SpinnerIcon className="h-8 w-6 shrink-0" />
          <span className="min-w-0">
            {reading ? "Das Etikett wird gelesen …" : "Das Foto wird hochgeladen …"}
          </span>
        </p>
        {scanning ? <p className="mt-1 text-ink-muted">Das dauert meist ein paar Sekunden</p> : null}
      </div>
      <Button
        variant="secondary"
        className="w-full"
        onClick={(event) => {
          if (settled(event)) onSkip();
        }}
      >
        {reading ? skipLabel : "Abbrechen"}
      </Button>
    </div>
  );
}

/** Mehrere Weine im Bild (Foto einer Weinkarte) oder zur Suche: «Welchen Wein meinst du?» */
export function ScanChoice({
  wines,
  from,
  onChoose,
}: {
  wines: ScannedWine[];
  from: "photo" | "search";
  onChoose: (wine: ScannedWine | null) => void;
}) {
  const settled = useSettled();
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-medium">Welchen Wein meinst du?</h2>
        <p className="mt-1 text-ink-muted">
          {from === "search" ? "Mehrere Weine passen dazu" : "Auf dem Foto stehen mehrere Weine"}
        </p>
      </div>
      <ul className="space-y-3">
        {wines.map((wine, index) => {
          const { title, detail } = scannedTitle(wine);
          return (
            <li key={index}>
              <button
                type="button"
                className="block min-h-14 w-full rounded-xl border border-line-strong bg-surface px-4 py-3 text-left transition-colors active:bg-raised"
                onClick={(event) => {
                  if (settled(event)) onChoose(wine);
                }}
              >
                <span className="block text-lg font-medium">{title}</span>
                {detail ? <span className="block text-ink-muted">{detail}</span> : null}
              </button>
            </li>
          );
        })}
      </ul>
      <Button
        variant="secondary"
        className="w-full"
        onClick={(event) => {
          if (settled(event)) onChoose(null);
        }}
      >
        Keiner davon
      </Button>
    </div>
  );
}
