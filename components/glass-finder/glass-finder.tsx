"use client";

import { unstable_rethrow } from "next/navigation";
import { startTransition, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { findGlassForLabel, type LabelGlassResult } from "@/app/(app)/glas-finder/actions";
import { discardPhoto } from "@/app/(app)/wein/actions";
import { CameraIcon, ChevronDownIcon, PictureIcon, SpinnerIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { ChoiceGroup } from "@/components/ui/choice";
import { Notice } from "@/components/ui/notice";
import { PhotoButton, ScanChoice, ScanProgress } from "@/components/wine/scan-steps";
import { useLabelScan } from "@/components/wine/use-label-scan";
import type { WebGlass } from "@/lib/glass-ai";
import { glassForLabel } from "@/lib/glass-finder";
import {
  describeGlassSource,
  standardGlass,
  type GlassKey,
  type GlassRecommendation,
  type GlassRule,
  type WineColor,
} from "@/lib/glasses";
import { FINDER_SCAN_MESSAGES, scannedTitle, type AiFailure, type ScannedWine } from "@/lib/scan";
import { useOnline } from "@/lib/use-online";
import { fetchWebGlass, needsWebGlass } from "@/lib/web-glass";

import { GlassAnswer } from "./glass-answer";
import { COLORS, FAILURES, GlassSearch } from "./glass-search";

type View =
  | { kind: "start" }
  | { kind: "typing" }
  /** Das Etikett verrät die Farbe nicht, und ohne sie lässt sich das Glas nicht wählen. */
  | { kind: "color"; wine: ScannedWine }
  /** Der Wein steht nicht auf Riedels Liste: Die KI sucht das ähnlichste Glas. */
  | { kind: "asking"; wine: ScannedWine }
  | {
      kind: "result";
      wine: ScannedWine;
      color: WineColor | null;
      glass: GlassKey;
      line: string;
      reason: string | null;
      failure: AiFailure | null;
      /** Aus der Suche im Internet: Quellen und Suchvorschläge stehen dabei */
      web: WebGlass | null;
    };

/**
 * Glas-Finder: Etikett fotografieren und das eine passende Glas sehen (Wunsch des
 * Auftraggebers, 22.12.2026). Eintippen geht weiterhin, als zweiter Weg. Riedels Liste
 * (`children`) liegt zugeklappt darunter. Vom Foto bleibt nichts gespeichert.
 */
export function GlassFinder({ rules, children }: { rules: GlassRule[]; children: ReactNode }) {
  const online = useOnline();
  const [view, setView] = useState<View>({ kind: "start" });
  const [photoPath, setPhotoPath] = useState("");

  const scan = useLabelScan({
    scan: true,
    photoPath,
    savedPath: "",
    messages: FINDER_SCAN_MESSAGES,
    onPhoto: setPhotoPath,
    onWine: (wine) => {
      decide(wine);
      // Das Foto hat seinen Dienst getan. Nach der Frage ans Glas, damit es sie nicht aufhält.
      if (photoPath) void discardPhoto(photoPath).catch(() => {});
      setPhotoPath("");
    },
  });

  // Wer die Seite verlässt, bricht einen laufenden Scan ab; das Foto wird weggeräumt.
  const { remove } = scan;
  const searching = useRef<AbortController | null>(null);
  useLayoutEffect(
    () => () => {
      remove();
      // Eine abgebrochene Suche zeigt nichts mehr an: beim Zurückkommen beginnt es von vorne.
      if (searching.current) setView((current) => (current.kind === "asking" ? { kind: "start" } : current));
      searching.current?.abort();
    },
    [remove],
  );

  function show(wine: ScannedWine, color: WineColor | null, glass: GlassRecommendation, web: WebGlass | null = null) {
    setView({
      kind: "result",
      wine,
      color,
      glass: glass.glass,
      line: describeGlassSource(glass.source, glass.match),
      reason: glass.reason,
      failure: null,
      web,
    });
  }

  function decide(wine: ScannedWine) {
    const answer = glassForLabel(wine, rules);
    if (answer.next === "color") setView({ kind: "color", wine });
    else if (wine.color && needsWebGlass(wine, wine.color, rules)) void ask(wine, wine.color);
    else if (answer.next === "ask") void ask(wine, answer.color);
    else show(wine, wine.color, answer.glass);
  }

  async function ask(wine: ScannedWine, color: WineColor) {
    setView({ kind: "asking", wine });
    searching.current?.abort();
    const controller = new AbortController();
    searching.current = controller;
    const web = await fetchWebGlass(wine, color, controller.signal);
    if (controller.signal.aborted) return;
    if (web) {
      show(wine, color, { glass: web.glass, source: "ki", match: web.matchedEntry, reason: web.reason }, web);
      return;
    }

    // Nichts gefunden oder zu langsam: die Frage ohne Internet, nur nach Riedels Liste.
    let result: LabelGlassResult;
    try {
      result = await findGlassForLabel({ wine, color });
    } catch (thrown) {
      unstable_rethrow(thrown);
      result = { ok: false, reason: "unreachable", glass: standardGlass({ ...wine, color }) };
    }
    startTransition(() => {
      if (result.ok) show(wine, color, result.glass);
      else {
        setView({
          kind: "result",
          wine,
          color,
          glass: result.glass,
          line: describeGlassSource("standard"),
          reason: null,
          failure: result.reason,
          web: null,
        });
      }
    });
  }

  function photograph(file: File) {
    setView({ kind: "start" });
    void scan.pick(file);
  }

  function type() {
    remove();
    setView({ kind: "typing" });
  }

  const { phase } = scan.state;
  if (phase === "uploading" || phase === "reading") {
    return <ScanProgress phase={phase} preview={scan.state.preview} scanning skipLabel="Abbrechen" onSkip={remove} />;
  }
  if (phase === "choosing") {
    return <ScanChoice wines={scan.state.wines} from={scan.state.from} onChoose={(wine) => (wine ? scan.choose(wine) : remove())} />;
  }

  switch (view.kind) {
    case "typing":
      return (
        <div className="space-y-5">
          <GlassSearch rules={rules} />
          <Button key="back" variant="secondary" className="w-full" onClick={() => setView({ kind: "start" })}>
            Zurück zum Foto
          </Button>
        </div>
      );

    case "color":
      return (
        <div className="space-y-5">
          <WineLine wine={view.wine} />
          <ChoiceGroup
            legend="Welche Farbe hat der Wein?"
            hint="Auf dem Etikett war sie nicht zu erkennen"
            options={COLORS}
            value=""
            onChange={(color) => decide({ ...view.wine, color })}
          />
        </div>
      );

    case "asking":
      return (
        <div className="space-y-5">
          <WineLine wine={view.wine} />
          <p role="status" className="flex gap-3 text-xl font-medium">
            <SpinnerIcon className="h-8 w-6 shrink-0" />
            <span className="min-w-0">Das passende Glas wird im Internet gesucht …</span>
          </p>
        </div>
      );

    case "result":
      return (
        <div className="space-y-5">
          <WineLine wine={view.wine} focus />
          {view.failure ? <Notice>{FAILURES[view.failure]}</Notice> : null}
          <GlassAnswer glass={view.glass} color={view.color} line={view.line} reason={view.reason} web={view.web} />
          <div className="space-y-3">
            <PhotoButton source="camera" variant="primary" onFile={photograph}>
              <CameraIcon className="size-6" />
              Nächstes Etikett fotografieren
            </PhotoButton>
            <Button variant="secondary" className="w-full" onClick={() => setView({ kind: "start" })}>
              Fertig
            </Button>
          </div>
        </div>
      );

    case "start":
      return (
        <div className="space-y-5">
          <p className="text-ink-muted">Fotografiere das Etikett, und du siehst, welches Glas passt</p>
          {!online ? (
            <Notice>Dein Handy hat gerade keine Verbindung. Du kannst den Wein eintippen.</Notice>
          ) : scan.note ? (
            <Notice tone={scan.note.tone}>{scan.note.text}</Notice>
          ) : null}
          <div className="space-y-3">
            {scan.note?.retry ? (
              <Button variant="secondary" className="w-full" onClick={scan.retry}>
                {scan.note.retry === "upload" ? "Nochmals hochladen" : "Etikett nochmals lesen"}
              </Button>
            ) : null}
            <PhotoButton source="camera" variant="primary" onFile={photograph}>
              <CameraIcon className="size-6" />
              Etikett fotografieren
            </PhotoButton>
            <PhotoButton source="gallery" onFile={photograph}>
              <PictureIcon className="size-6" />
              Aus der Galerie wählen
            </PhotoButton>
            <Button variant="secondary" className="w-full" onClick={type}>
              Wein eintippen
            </Button>
          </div>
          <SixGlasses>{children}</SixGlasses>
        </div>
      );
  }
}

/** Welcher Wein gelesen wurde – damit man sieht, ob die App den richtigen meint. */
function WineLine({ wine, focus = false }: { wine: ScannedWine; focus?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!focus) return;
    window.scrollTo(0, 0);
    ref.current?.focus({ preventScroll: true });
  }, [focus]);
  const { title, detail } = scannedTitle(wine);
  return (
    <div ref={ref} tabIndex={-1} className="outline-none">
      <p className="text-xl font-medium">{title}</p>
      {detail ? <p className="text-ink-muted">{detail}</p> : null}
    </div>
  );
}

/** Riedels Liste zum Nachschlagen (SPEC §8), zugeklappt. */
function SixGlasses({ children }: { children: ReactNode }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <div className="border-t border-line pt-3">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-14 w-full select-none items-center justify-between gap-3 rounded-xl py-2 text-left text-lg font-medium text-ink transition-colors active:bg-raised"
      >
        <span className="min-w-0">Deine sechs Gläser nachschlagen</span>
        <ChevronDownIcon className={`size-6 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      <div id={id} hidden={!open} className="space-y-3 pt-2">
        {children}
      </div>
    </div>
  );
}
