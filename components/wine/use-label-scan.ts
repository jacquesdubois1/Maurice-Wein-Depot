"use client";

import { unstable_rethrow } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { discardPhoto, preparePhotoUpload, type PhotoUpload } from "@/app/(app)/wein/actions";
import { preparePhoto, uploadPhoto } from "@/lib/photo-client";
import { rememberPreview } from "@/lib/photo-urls";
import { SCAN_MESSAGES, SEARCH_MESSAGES, readScanResponse, type ScanResponse, type ScannedWine } from "@/lib/scan";

/** Wo der Ablauf «Foto → Scan» gerade steht (SPEC §6). */
export type ScanState =
  | { phase: "idle" }
  /** Das Foto wird verkleinert und hochgeladen */
  | { phase: "uploading"; preview: string }
  /** Die KI liest das Etikett */
  | { phase: "reading"; preview: string }
  /** Die KI sucht einen eingetippten Wein */
  | { phase: "searching"; query: string }
  /** Mehrere Weine im Bild oder zur Suche: «Welchen Wein meinst du?» */
  | { phase: "choosing"; wines: ScannedWine[]; from: "photo" | "search" };

type Task = { kind: "photo"; path: string; preview: string } | { kind: "search"; query: string };

/** Was nach einem Versuch über dem Formular steht. */
export type ScanNote = {
  tone: "info" | "error";
  text: string;
  /** Lässt sich der Schritt wiederholen? `upload`: Foto nochmals hochladen, `scan`: nochmals lesen */
  retry?: "upload" | "scan";
};

/** Der Browser wartet etwas länger als der Server (20 Sekunden für die KI). */
const SCAN_TIMEOUT_MS = 30_000;

const READ_NOTE: ScanNote = {
  tone: "info",
  text: "Die Angaben stammen vom Etikett. Bitte prüfe sie, bevor du speicherst.",
};

const FOUND_NOTE: ScanNote = {
  tone: "info",
  text: "Die Angaben stammen von der KI. Bitte prüfe sie, bevor du speicherst.",
};

/**
 * Der Ablauf vom gewählten Foto bis zu den Angaben im Formular: verkleinern, hochladen,
 * lesen lassen. Nichts davon hält das Formular auf – scheitert ein Schritt, steht eine
 * Meldung da, und es geht von Hand weiter.
 */
export function useLabelScan(options: {
  /** Erfassen: Das Foto wird gelesen. Bearbeiten: Es wird nur hochgeladen. */
  scan: boolean;
  /** Pfad des Fotos, das gerade im Formular steht */
  photoPath: string;
  /** Foto des gespeicherten Weins: Es wird erst beim Speichern ersetzt, nie vorher gelöscht. */
  savedPath: string;
  onPhoto: (path: string) => void;
  onWine: (wine: ScannedWine) => void;
  /** Meldungen, wenn etwas nicht klappt; ohne Angabe die des Formulars. */
  messages?: typeof SCAN_MESSAGES;
}) {
  const [state, setState] = useState<ScanState>({ phase: "idle" });
  const [note, setNote] = useState<ScanNote | null>(null);

  // Immer der neueste Stand, auch in einem Ablauf, der schon läuft.
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  const run = useRef<{ id: number; abort: AbortController } | null>(null);
  const counter = useRef(0);
  /** Das Foto, das sich nicht hochladen liess – für «Nochmals versuchen». */
  const waiting = useRef<File | null>(null);
  /** Vorschau des Fotos, das gerade im Formular steht – für «Etikett nochmals lesen». */
  const previewOf = useRef<{ path: string; url: string } | null>(null);

  const begin = useCallback(() => {
    run.current?.abort.abort();
    const started = { id: ++counter.current, abort: new AbortController() };
    run.current = started;
    return { ...started, stale: () => run.current?.id !== started.id };
  }, []);

  /** Die KI fragen: das Foto lesen oder einen eingetippten Wein suchen. */
  const request = useCallback(async (task: Task, current: ReturnType<typeof begin>) => {
    const search = task.kind === "search";
    setState(search ? { phase: "searching", query: task.query } : { phase: "reading", preview: task.preview });
    const messages = search ? SEARCH_MESSAGES : (latest.current.messages ?? SCAN_MESSAGES);

    let timedOut = false;
    const timer = window.setTimeout(() => {
      timedOut = true;
      current.abort.abort();
    }, SCAN_TIMEOUT_MS);

    let response: ScanResponse;
    try {
      const answer = await fetch(search ? "/api/wine-search" : "/api/scan", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(search ? { query: task.query } : { path: task.path }),
        signal: current.abort.signal,
      });
      response = readScanResponse(await answer.json(), { currentYear: new Date().getFullYear() });
    } catch {
      // Abgebrochen mit «Nicht warten»: Es geht ohne Meldung von Hand weiter.
      if (current.abort.signal.aborted && !timedOut) return;
      response = { ok: false, reason: timedOut ? "timeout" : "unreachable" };
    } finally {
      window.clearTimeout(timer);
    }
    if (current.stale()) return;

    if (!response.ok) {
      // Die Suche lässt sich mit ihrem eigenen Knopf wiederholen.
      const again =
        !search && (response.reason === "timeout" || response.reason === "unreachable" || response.reason === "failed");
      setState({ phase: "idle" });
      setNote({ tone: "error", text: messages[response.reason], retry: again ? "scan" : undefined });
      return;
    }
    if (response.wines.length === 0) {
      setState({ phase: "idle" });
      setNote({ tone: "info", text: messages.nothing });
      return;
    }
    if (response.wines.length === 1) {
      latest.current.onWine(response.wines[0]);
      setState({ phase: "idle" });
      setNote(search ? FOUND_NOTE : READ_NOTE);
      return;
    }
    setState({ phase: "choosing", wines: response.wines, from: search ? "search" : "photo" });
  }, []);

  /** Einen eingetippten Wein suchen (Erfassen ohne Foto). */
  const search = useCallback(
    (query: string) => {
      setNote(null);
      void request({ kind: "search", query }, begin());
    },
    [begin, request],
  );

  /** Ein Foto wurde aufgenommen oder gewählt. */
  const pick = useCallback(
    async (file: File) => {
      const current = begin();
      const preview = URL.createObjectURL(file);
      waiting.current = null;
      setNote(null);
      setState({ phase: "uploading", preview });

      const prepared = await preparePhoto(file);
      if (current.stale()) return;
      if (!prepared) {
        setState({ phase: "idle" });
        setNote({ tone: "error", text: (latest.current.messages ?? SCAN_MESSAGES).photo });
        return;
      }

      let target: PhotoUpload | null = null;
      try {
        target = await preparePhotoUpload({ type: prepared.type, thumb: prepared.thumb !== null });
      } catch (error) {
        unstable_rethrow(error);
      }
      const uploaded = target ? await uploadPhoto(target.photo.url, prepared.photo, current.abort.signal) : false;
      if (current.stale()) {
        // Inzwischen abgebrochen: Das Foto gehört zu nichts mehr.
        if (uploaded && target) void discardPhoto(target.photo.path).catch(() => {});
        return;
      }
      if (!uploaded || !target) {
        waiting.current = file;
        setState({ phase: "idle" });
        setNote({ tone: "error", text: (latest.current.messages ?? SCAN_MESSAGES).upload, retry: "upload" });
        return;
      }

      const path = target.photo.path;
      rememberPreview(path, prepared.photo);
      if (target.thumb && prepared.thumb) {
        // Fehlt das kleine Bild, zeigt die Liste die gezeichnete Flasche.
        const small = await uploadPhoto(target.thumb.url, prepared.thumb, current.abort.signal);
        if (small) rememberPreview(target.thumb.path, prepared.thumb);
      }
      if (current.stale()) {
        void discardPhoto(path).catch(() => {});
        return;
      }

      const { photoPath: before, savedPath, onPhoto, scan } = latest.current;
      previewOf.current = { path, url: preview };
      onPhoto(path);
      if (before && before !== savedPath && before !== path) void discardPhoto(before).catch(() => {});

      if (scan) await request({ kind: "photo", path, preview }, current);
      else setState({ phase: "idle" });
    },
    [begin, request],
  );

  /** «Nicht warten» bzw. «Abbrechen»: zurück zum Formular. Ein fertig hochgeladenes Foto bleibt. */
  const skip = useCallback(() => {
    run.current?.abort.abort();
    run.current = null;
    setState({ phase: "idle" });
  }, []);

  /** Antwort auf «Welchen Wein meinst du?». `null`: keiner davon. */
  const from = state.phase === "choosing" ? state.from : "photo";
  const choose = useCallback(
    (wine: ScannedWine | null) => {
      if (wine) latest.current.onWine(wine);
      setState({ phase: "idle" });
      if (from === "search") setNote(wine ? FOUND_NOTE : { tone: "info", text: SEARCH_MESSAGES.nothing });
      else setNote(wine ? READ_NOTE : null);
    },
    [from],
  );

  /** Den gescheiterten Schritt wiederholen. */
  const retry = useCallback(() => {
    if (note?.retry === "upload" && waiting.current) {
      void pick(waiting.current);
    } else if (note?.retry === "scan" && latest.current.photoPath) {
      const path = latest.current.photoPath;
      const preview = previewOf.current?.path === path ? previewOf.current.url : "";
      setNote(null);
      void request({ kind: "photo", path, preview }, begin());
    }
  }, [begin, note, pick, request]);

  /** Das Foto aus dem Formular nehmen. */
  const remove = useCallback(() => {
    const { photoPath: before, savedPath, onPhoto } = latest.current;
    run.current?.abort.abort();
    run.current = null;
    waiting.current = null;
    onPhoto("");
    setNote(null);
    setState({ phase: "idle" });
    if (before && before !== savedPath) void discardPhoto(before).catch(() => {});
  }, []);

  const clearNote = useCallback(() => setNote(null), []);

  return { state, note, pick, search, skip, choose, retry, remove, clearNote };
}
