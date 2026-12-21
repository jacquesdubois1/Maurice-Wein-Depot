"use client";

import { unstable_rethrow, useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type FormEvent,
  type KeyboardEvent,
} from "react";

import {
  addToExistingWine,
  discardPhoto,
  getPhotoUrl,
  saveWine,
  type DuplicateWine,
  type SaveWineResult,
} from "@/app/(app)/wein/actions";
import { CameraIcon, PictureIcon, SpinnerIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { ChoiceGroup } from "@/components/ui/choice";
import { Confirm } from "@/components/ui/confirm";
import {
  CHECK_MARK,
  CheckboxField,
  FieldError,
  SelectField,
  TextAreaField,
  TextField,
} from "@/components/ui/field";
import { Loading } from "@/components/ui/loading";
import { Notice } from "@/components/ui/notice";
import { Stepper } from "@/components/ui/stepper";
import { sameGlassInput } from "@/lib/glass-ai";
import {
  GLASS_KEYS,
  GLASS_SHORT_NAMES,
  describeGlassSource,
  type GlassRule,
  type WineForGlass,
} from "@/lib/glasses";
import { canGoBackInApp } from "@/lib/leave";
import { photoUrl } from "@/lib/photo-urls";
import { applyScan, type ScannedWine } from "@/lib/scan";
import { useHydrated } from "@/lib/use-hydrated";
import { useOnline } from "@/lib/use-online";
import { useSettled } from "@/lib/use-settled";
import { WINE_MESSAGES } from "@/lib/wine-errors";
import {
  INFO_FIELDS,
  LIMITS,
  NEW_WINE_DRAFT_KEY,
  emptyWineForm,
  formatDraftTime,
  glassInputFromForm,
  hasInfoValues,
  parseCount,
  parseDraft,
  parseWineForm,
  sameFormValues,
  sameInfo,
  serializeDraft,
  type AiField,
  type SourceType,
  type StockBaseline,
  type StockRowValues,
  type WineFormErrors,
  type WineFormValues,
} from "@/lib/wine-form";
import {
  describeRuleScope,
  isManualChoice,
  recommendWithKnown,
  ruleTarget,
  type GlassFields,
} from "@/lib/wine-glass";
import { COLOR_NAMES, formatBottles } from "@/lib/wine-text";

import { GlassName } from "./glass-name";
import { LabelPhoto } from "./label-photo";
import { RatingField } from "./rating";
import { PhotoButton, ScanChoice, ScanProgress, ScanStart } from "./scan-steps";
import { useLabelScan } from "./use-label-scan";

type LocationOption = { id: string; name: string };

export type WineFormProps = {
  locations: LocationOption[];
  rules: GlassRule[];
  /** Bearbeiten: der Wein, wie er gespeichert ist. Ohne diese Angabe: neuer Wein. */
  editing?: {
    id: string;
    values: WineFormValues;
    baseline: StockBaseline[];
    /**
     * Hat die KI das Glas dieses Weins gewählt: ihre Antwort und die Angaben, zu denen
     * sie gehört. Sie gilt weiter, solange sich daran nichts ändert.
     */
    aiGlass?: { fields: GlassFields; input: WineForGlass } | null;
  };
  /** Signierte Adressen der Fotos, die der Server schon kennt (Pfad → Adresse) */
  photoUrls?: Record<string, string>;
};

const COLOR_OPTIONS = (["rot", "weiss", "rose"] as const).map((value) => ({
  value,
  label: COLOR_NAMES[value],
}));

const SOURCE_OPTIONS: { value: SourceType; label: string }[] = [
  { value: "gekauft", label: "Gekauft" },
  { value: "geschenkt", label: "Geschenkt" },
];

/** Vorschläge für das Feld «Land» – so geschrieben, wie die Glas-Empfehlung sie kennt. */
const COUNTRIES = [
  "Schweiz",
  "Frankreich",
  "Italien",
  "Spanien",
  "Portugal",
  "Deutschland",
  "Österreich",
  "USA",
  "Argentinien",
  "Chile",
  "Südafrika",
  "Australien",
  "Neuseeland",
];

// Der Entwurf liegt im Speicher des Handys. Ist der gesperrt oder voll, geht es ohne.
function readDraft(locationIds: readonly string[]) {
  try {
    return parseDraft(window.localStorage.getItem(NEW_WINE_DRAFT_KEY), locationIds);
  } catch {
    return null;
  }
}

function writeDraft(values: WineFormValues, empty: WineFormValues) {
  try {
    if (sameFormValues(values, empty)) window.localStorage.removeItem(NEW_WINE_DRAFT_KEY);
    else window.localStorage.setItem(NEW_WINE_DRAFT_KEY, serializeDraft(values, new Date()));
  } catch {
    // Dann ist der Entwurf nur nicht gesichert.
  }
}

function clearDraft() {
  try {
    window.localStorage.removeItem(NEW_WINE_DRAFT_KEY);
  } catch {
    // nichts zu tun
  }
}

/**
 * Formular für «Wein erfassen» und «Wein bearbeiten».
 *
 * Erscheint erst, wenn die App im Browser bereit ist: Sonst ginge verloren, was jemand
 * in den ersten Augenblicken tippt. Bei jedem neuen Aufruf der Seite beginnt es frisch
 * (beim Erfassen mit dem gesicherten Entwurf); über «zurück» kommt man in den Stand,
 * den man verlassen hat.
 */
export function WineForm(props: WineFormProps) {
  const hydrated = useHydrated();
  const { bfcacheId } = useRouter();
  if (!hydrated) return <Loading label="Das Formular wird geladen …" rows={8} />;
  return <Fields key={bfcacheId} {...props} />;
}

function Fields({ locations, rules, editing, photoUrls }: WineFormProps) {
  const router = useRouter();
  const formId = useId();
  const online = useOnline();
  const locationIds = useMemo(() => locations.map((location) => location.id), [locations]);

  // Stand beim Öffnen. Er bleibt fest, auch wenn die Seite im Hintergrund neue Daten
  // bekommt: «Unverändert» und der Bestand zum Vergleich beziehen sich immer auf ihn.
  const [start] = useState(() => {
    if (editing) {
      return { values: editing.values, pristine: editing.values, baseline: editing.baseline, draft: null };
    }
    const pristine = emptyWineForm(locationIds);
    const draft = readDraft(locationIds);
    return {
      values: draft?.values ?? pristine,
      pristine,
      baseline: [] as StockBaseline[],
      draft: draft ? formatDraftTime(draft.savedAt, new Date()) : null,
    };
  });

  const [values, setValues] = useState(start.values);
  const [errors, setErrors] = useState<WineFormErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState(start.draft);
  const [focusRequest, setFocusRequest] = useState<{ keys: string[] } | null>(null);
  const [pending, startTransition] = useTransition();
  // Gespeichert oder abgebrochen: Die Seite wird gleich verlassen, bis dahin bleibt alles gesperrt.
  const [done, setDone] = useState<"saved" | "cancelled" | null>(null);
  const [choosingGlass, setChoosingGlass] = useState(start.values.glass !== "");
  // Erfassen beginnt mit dem Foto (SPEC §6) – ausser es liegt schon ein Entwurf da.
  const [step, setStep] = useState<"start" | "form">(editing || start.draft ? "form" : "start");
  const [infoOpen, setInfoOpen] = useState(hasInfoValues(start.values));
  const [duplicate, setDuplicate] = useState<DuplicateWine | null>(null);
  const [signed, setSigned] = useState<Record<string, string>>(photoUrls ?? {});
  const saving = pending || done === "saved";
  const busy = pending || done !== null;

  // Foto des gespeicherten Weins: Es wird erst beim Speichern ersetzt.
  const savedPhoto = editing ? start.values.photoPath : "";
  const scan = useLabelScan({
    scan: !editing,
    photoPath: values.photoPath,
    savedPath: savedPhoto,
    onPhoto: (path) => setValues((current) => ({ ...current, photoPath: path })),
    onWine: (wine: ScannedWine) => {
      setValues((current) => applyScan(current, wine));
      setErrors({});
      if (wine.info) setInfoOpen(true);
    },
  });
  const phase = scan.state.phase;

  const form = useRef<HTMLFormElement>(null);
  const submitButton = useRef<HTMLButtonElement>(null);
  const lastSaved = useRef(start.values);

  // Entwurf sichern (SPEC §8): Jede Änderung liegt sofort im Speicher des Handys.
  useEffect(() => {
    if (editing || values === lastSaved.current) return;
    lastSaved.current = values;
    writeDraft(values, start.pristine);
  }, [editing, values, start]);

  // Nach einem Versuch mit Fehlern: zum ersten betroffenen Feld. Ohne Feld (z. B. keine
  // Verbindung) rollt die Meldung über dem Knopf ins Bild.
  useEffect(() => {
    if (!focusRequest) return;
    const marked = Array.from(form.current?.querySelectorAll<HTMLElement>("[data-field]") ?? []);
    const first = marked.find((element) => focusRequest.keys.includes(element.dataset.field ?? ""));
    const control = first?.querySelector<HTMLElement>("input, select, textarea, button");
    if (control) {
      control.focus();
    } else {
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      submitButton.current?.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
    }
  }, [focusRequest]);

  // Wer die Seite verlässt und über «vorwärts» zurückkommt, findet keinen hängenden Knopf
  // und keine offene Frage.
  useLayoutEffect(
    () => () => {
      setDone(null);
      setDuplicate(null);
    },
    [],
  );

  // Jeder Schritt beginnt oben: Was eben erschienen ist, steht im Bild.
  const view = phase === "idle" ? step : phase;
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [view]);

  // Foto eines Entwurfs: Die Adresse zum Ansehen stellt der Server aus.
  const photoPath = values.photoPath;
  useEffect(() => {
    if (!photoPath || signed[photoPath] !== undefined || photoUrl(photoPath, null)) return;
    let live = true;
    getPhotoUrl(photoPath)
      .then((url) => {
        if (live) setSigned((current) => ({ ...current, [photoPath]: url ?? "" }));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [photoPath, signed]);

  function clearErrors(matches: (key: string) => boolean) {
    setErrors((current) =>
      Object.keys(current).some(matches)
        ? Object.fromEntries(Object.entries(current).filter(([key]) => !matches(key)))
        : current,
    );
  }

  function set<K extends keyof WineFormValues>(key: K, value: WineFormValues[K]) {
    setValues((current) => {
      const next = { ...current, [key]: value };
      // Von Hand geändert: Der Vermerk «bitte prüfen» fällt weg.
      if (current.aiFields.includes(key as AiField)) {
        next.aiFields = current.aiFields.filter((field) => field !== key);
      }
      // Eine von Hand geänderte Wein-Info ist keine KI-Einschätzung mehr (SPEC §6) –
      // ausser sie steht wieder genau so da wie beim Öffnen.
      if ((INFO_FIELDS as readonly string[]).includes(key)) {
        next.infoAi = start.values.infoAi && sameInfo(next, start.values);
      }
      return next;
    });
    clearErrors((name) => name === key);
    setDuplicate(null);
  }

  function setStock(change: (rows: StockRowValues[]) => StockRowValues[]) {
    setValues((current) => ({ ...current, stock: change(current.stock) }));
    clearErrors((name) => name === "stock" || name.startsWith("stock."));
    setDuplicate(null);
  }

  /** Steht bei diesem Feld «bitte prüfen»? */
  const marked = (field: AiField) => values.aiFields.includes(field);

  const freeLocation = locations.find(
    (location) => !values.stock.some((row) => row.locationId === location.id),
  );

  /** Zurück, woher man kam – ohne doppelte Seite im Verlauf. */
  function leave(fallback: string) {
    if (canGoBackInApp()) router.back();
    else router.replace(fallback);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    const field = event.target;
    if (!(field instanceof HTMLInputElement) || field.type === "checkbox" || field.type === "radio") {
      return;
    }
    // «Enter» in einem Textfeld speichert nicht das ganze Formular. Folgt direkt ein
    // weiteres Textfeld, geht es dorthin; sonst schliesst sich die Tastatur.
    event.preventDefault();
    const controls = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>("input, select, textarea, button"),
    ).filter((control) => !control.matches(":disabled") && control.getClientRects().length > 0);
    const next = controls[controls.indexOf(field) + 1];
    const isTextField =
      next instanceof HTMLTextAreaElement ||
      (next instanceof HTMLInputElement && next.type !== "checkbox" && next.type !== "radio");
    if (isTextField) next.focus();
    else field.blur();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const parsed = parseWineForm(values, {
      mode: editing ? "edit" : "create",
      locationIds,
      currentYear: new Date().getFullYear(),
    });
    if (!parsed.ok) {
      setErrors(parsed.errors);
      setMessage(WINE_MESSAGES.checkFields);
      setFocusRequest({ keys: Object.keys(parsed.errors) });
      return;
    }
    setErrors({});
    if (!navigator.onLine) {
      setMessage(WINE_MESSAGES.unreachable);
      setFocusRequest({ keys: [] });
      return;
    }
    setMessage(null);

    setDuplicate(null);

    startTransition(async () => {
      let result: SaveWineResult;
      try {
        result = await saveWine({
          id: editing?.id ?? null,
          values,
          baseline: start.baseline,
          changed: editing
            ? {
                photo: values.photoPath !== start.values.photoPath,
                info: !sameInfo(values, start.values) || values.infoAi !== start.values.infoAi,
              }
            : undefined,
        });
      } catch (error) {
        unstable_rethrow(error);
        result = { ok: false, errors: {}, message: WINE_MESSAGES.unreachable };
      }

      if (result.ok) {
        const saved = result;
        if (!editing) clearDraft();
        startTransition(() => {
          setDone("saved");
          // Neuer Wein: weiter zu seiner Seite. Geändert: zurück zur Seite des Weins.
          if (editing) leave(`/wein/${saved.id}`);
          else router.replace(`/wein/${saved.id}`);
        });
        return;
      }

      const failure = result;
      startTransition(() => {
        if (failure.duplicate) {
          // Diesen Wein gibt es schon (SPEC §8): fragen statt einen zweiten Eintrag anlegen.
          setDuplicate(failure.duplicate);
          return;
        }
        setErrors(failure.errors);
        setMessage(failure.message ?? WINE_MESSAGES.checkFields);
        setFocusRequest({ keys: Object.keys(failure.errors) });
        if (Object.keys(failure.errors).some((key) => key.startsWith("info"))) setInfoOpen(true);
      });
    });
  }

  /** «Ja, Bestand erhöhen»: Die Flaschen aus dem Formular kommen zum bestehenden Wein. */
  function addToDuplicate(existing: DuplicateWine) {
    if (busy) return;
    setMessage(null);
    startTransition(async () => {
      let result: SaveWineResult;
      try {
        result = await addToExistingWine({ wineId: existing.id, values });
      } catch (error) {
        unstable_rethrow(error);
        result = { ok: false, errors: {}, message: WINE_MESSAGES.unreachable };
      }

      if (result.ok) {
        const saved = result;
        clearDraft();
        startTransition(() => {
          setDone("saved");
          router.replace(`/wein/${saved.id}`);
        });
        return;
      }

      const failure = result;
      startTransition(() => {
        setDuplicate(null);
        setErrors(failure.errors);
        setMessage(failure.message ?? WINE_MESSAGES.checkFields);
        setFocusRequest({ keys: Object.keys(failure.errors) });
      });
    });
  }

  /** Ein Foto, das zu keinem gespeicherten Wein gehört, bleibt nicht im Speicher liegen. */
  function dropPhoto() {
    if (values.photoPath && values.photoPath !== savedPhoto) {
      void discardPhoto(values.photoPath).catch(() => {});
    }
  }

  function discardDraft() {
    dropPhoto();
    clearDraft();
    scan.clearNote();
    setValues(start.pristine);
    setErrors({});
    setMessage(null);
    setDraftNote(null);
    setDuplicate(null);
    setInfoOpen(false);
    setStep("start");
  }

  function cancel() {
    dropPhoto();
    if (!editing) clearDraft();
    setDone("cancelled");
    leave(editing ? `/wein/${editing.id}` : "/");
  }

  /** Ein Foto wurde aufgenommen oder gewählt: Ab jetzt geht es im Formular weiter. */
  function handleFile(file: File) {
    setStep("form");
    setDuplicate(null);
    void scan.pick(file);
  }

  // --- Glas: live aus dem, was gerade im Formular steht (SPEC §7) ---
  const glassInput = glassInputFromForm(values);
  const aiGlass = editing?.aiGlass;
  const knownGlass = aiGlass && glassInput && sameGlassInput(aiGlass.input, glassInput) ? aiGlass.fields : null;
  const recommended = glassInput ? recommendWithKnown(glassInput, rules, knownGlass) : null;
  const manual =
    recommended !== null &&
    isManualChoice({ glass: values.glass, remember: false }, recommended.glass);
  const shownGlass = recommended ? (values.glass !== "" && manual ? values.glass : recommended.glass) : null;
  const target = manual && glassInput ? ruleTarget(glassInput, rules) : null;

  const bought = values.sourceType === "gekauft";
  const dirty = !sameFormValues(values, start.pristine);
  const stockError = (index: number) => errors[`stock.${index}`];
  const infoShown = infoOpen || hasInfoValues(values);
  const bottles = values.stock.reduce((sum, row) => sum + (parseCount(row.count) ?? 0), 0);

  // --- Schritte vor dem Formular (SPEC §6) ---
  if (scan.state.phase === "uploading" || scan.state.phase === "reading") {
    return (
      <ScanProgress
        phase={scan.state.phase}
        preview={scan.state.preview}
        scanning={!editing}
        onSkip={scan.skip}
      />
    );
  }
  if (scan.state.phase === "choosing") {
    return <ScanChoice wines={scan.state.wines} onChoose={scan.choose} />;
  }
  if (step === "start") {
    return <ScanStart online={online} onFile={handleFile} onManual={() => setStep("form")} />;
  }

  return (
    <form
      ref={form}
      noValidate
      onSubmit={handleSubmit}
      onKeyDown={handleKeyDown}
      className="space-y-5"
    >
      {draftNote ? (
        <Notice>
          <p>Dein Entwurf von {draftNote} ist wieder da.</p>
          <div className="mt-3">
            <Confirm
              label="Entwurf verwerfen"
              variant="secondary"
              question="Entwurf wirklich verwerfen? Was du eingetippt hast, geht verloren."
              confirmLabel="Ja, verwerfen"
              cancelLabel="Behalten"
              disabled={busy}
              onConfirm={discardDraft}
            />
          </div>
        </Notice>
      ) : editing ? null : (
        <p className="text-ink-muted">
          Nur der Name und die Farbe müssen sein. Alles andere kannst du später ergänzen.
        </p>
      )}

      {scan.note ? (
        <Notice tone={scan.note.tone}>
          <p>{scan.note.text}</p>
          {scan.note.retry ? (
            <ScanRetry
              label={scan.note.retry === "upload" ? "Nochmals hochladen" : "Etikett nochmals lesen"}
              disabled={busy}
              onRetry={scan.retry}
            />
          ) : null}
        </Notice>
      ) : null}

      <fieldset disabled={busy} className="min-w-0 space-y-5">
        <Card>
          <CardTitle>Etikett</CardTitle>
          {values.photoPath ? (
            <>
              <LabelPhoto
                key={`${values.photoPath}:${signed[values.photoPath] ? 1 : 0}`}
                path={values.photoPath}
                url={signed[values.photoPath]}
                alt="Foto des Etiketts"
                sizes="(min-width: 36rem) 32rem, 100vw"
                className="mt-3 h-64 rounded-xl"
                fallback={<p className="mt-3 text-ink-muted">Das Foto wird gerade nicht angezeigt</p>}
              />
              <div className="mt-3 space-y-3">
                <PhotoButton source="gallery" disabled={busy} onFile={handleFile}>
                  Anderes Foto wählen
                </PhotoButton>
                <Confirm
                  label="Foto entfernen"
                  variant="secondary"
                  question="Foto wirklich entfernen?"
                  confirmLabel="Ja, entfernen"
                  disabled={busy}
                  onConfirm={scan.remove}
                />
              </div>
            </>
          ) : (
            <div className="mt-3 space-y-3">
              <PhotoButton source="camera" disabled={busy} onFile={handleFile}>
                <CameraIcon className="size-6" />
                Etikett fotografieren
              </PhotoButton>
              <PhotoButton source="gallery" disabled={busy} onFile={handleFile}>
                <PictureIcon className="size-6" />
                Aus der Galerie wählen
              </PhotoButton>
            </div>
          )}
        </Card>

        <Card>
          <CardTitle>Wein</CardTitle>
          <div className="mt-3 space-y-4">
            <TextField
              label="Produzent"
              hint="Weingut oder Kellerei"
              field="producer"
              mark={marked("producer")}
              value={values.producer}
              onChange={(event) => set("producer", event.target.value)}
              error={errors.producer}
              maxLength={LIMITS.producer}
              autoComplete="off"
              autoCapitalize="words"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="next"
            />
            <TextField
              label="Name des Weins"
              field="name"
              mark={marked("name")}
              value={values.name}
              onChange={(event) => set("name", event.target.value)}
              error={errors.name}
              maxLength={LIMITS.name}
              autoComplete="off"
              autoCapitalize="words"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="next"
            />
            <TextField
              label="Jahrgang"
              field="vintage"
              mark={marked("vintage")}
              narrow
              value={values.vintage}
              onChange={(event) => set("vintage", event.target.value)}
              error={errors.vintage}
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={4}
              autoComplete="off"
              enterKeyHint="done"
              className="tabular-nums"
            />
          </div>
        </Card>

        <Card>
          <CardTitle>Art</CardTitle>
          <div className="mt-3">
            <ChoiceGroup
              legend="Farbe"
              field="color"
              options={COLOR_OPTIONS}
              value={values.color}
              onChange={(color) => set("color", color)}
              error={errors.color}
              hint={marked("color") ? `Vom Etikett gelesen, ${CHECK_MARK}` : undefined}
            />
            <div className="mt-3">
              <CheckboxField
                label="Schaumwein"
                hint={marked("sparkling") ? `Vom Etikett gelesen, ${CHECK_MARK}` : undefined}
                checked={values.sparkling}
                onChange={(event) => set("sparkling", event.target.checked)}
              />
              <CheckboxField
                label="Süsswein"
                hint={marked("sweet") ? `Vom Etikett gelesen, ${CHECK_MARK}` : undefined}
                checked={values.sweet}
                onChange={(event) => set("sweet", event.target.checked)}
              />
              <CheckboxField
                label="Im Eichenfass ausgebaut"
                hint={
                  marked("oaked")
                    ? `Vom Etikett gelesen, ${CHECK_MARK}`
                    : "Bei Weisswein wichtig für das Glas"
                }
                checked={values.oaked === "ja"}
                onChange={(event) => set("oaked", event.target.checked ? "ja" : "")}
              />
            </div>
          </div>
        </Card>

        <Card>
          <CardTitle>Herkunft und Rebsorten</CardTitle>
          <div className="mt-3 space-y-4">
            <TextField
              label="Land"
              field="country"
              mark={marked("country")}
              list={`${formId}-countries`}
              value={values.country}
              onChange={(event) => set("country", event.target.value)}
              error={errors.country}
              maxLength={LIMITS.country}
              autoComplete="off"
              autoCapitalize="words"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="next"
            />
            <datalist id={`${formId}-countries`}>
              {COUNTRIES.map((country) => (
                <option key={country} value={country} />
              ))}
            </datalist>
            <TextField
              label="Region"
              hint="Zum Beispiel Wallis oder Toskana"
              field="region"
              mark={marked("region")}
              value={values.region}
              onChange={(event) => set("region", event.target.value)}
              error={errors.region}
              maxLength={LIMITS.region}
              autoComplete="off"
              autoCapitalize="words"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="next"
            />
            <TextField
              label="Appellation"
              hint="Zum Beispiel Pauillac oder Barolo"
              field="appellation"
              mark={marked("appellation")}
              value={values.appellation}
              onChange={(event) => set("appellation", event.target.value)}
              error={errors.appellation}
              maxLength={LIMITS.appellation}
              autoComplete="off"
              autoCapitalize="words"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="next"
            />
            {/* Zwei Zeilen hoch: Drei Rebsorten haben auf dem Handy in einer Zeile keinen Platz. */}
            <TextAreaField
              label="Rebsorten"
              hint="Mit Komma, die wichtigste zuerst"
              field="grapes"
              mark={marked("grapes")}
              minLines={2}
              value={values.grapes}
              onChange={(event) => set("grapes", event.target.value)}
              error={errors.grapes}
              maxLength={600}
              autoComplete="off"
              autoCapitalize="words"
              autoCorrect="off"
              spellCheck={false}
            />
          </div>
        </Card>

        <Card>
          <CardTitle>Glas</CardTitle>
          {recommended && glassInput && shownGlass ? (
            <>
              <div aria-live="polite">
                <p className="text-xl font-medium">
                  <GlassName glass={shownGlass} />
                </p>
                <p className="text-ink-muted">
                  {manual
                    ? `Deine Wahl, empfohlen wäre ${GLASS_SHORT_NAMES[recommended.glass]}`
                    : recommended.source === "standard"
                      ? "Nicht auf Riedels Liste. Beim Speichern sucht die App das ähnlichste Glas."
                      : describeGlassSource(recommended.source, recommended.match)}
                </p>
              </div>
              <Button
                variant="secondary"
                className="mt-3 w-full"
                aria-expanded={choosingGlass}
                onClick={() => setChoosingGlass((open) => !open)}
              >
                {choosingGlass ? "Auswahl schliessen" : "Anderes Glas wählen"}
              </Button>
              {choosingGlass ? (
                <fieldset className="mt-3 min-w-0">
                  <legend className="font-medium">Welches Glas soll es sein?</legend>
                  <div className="mt-1 divide-y divide-line">
                    {GLASS_KEYS.map((glass) => (
                      <label key={glass} className="flex min-h-12 cursor-pointer items-center gap-3 py-2">
                        <input
                          type="radio"
                          name={`${formId}-glass`}
                          checked={shownGlass === glass}
                          onChange={() => set("glass", glass === recommended.glass ? "" : glass)}
                          className="size-7 shrink-0 accent-ink"
                        />
                        <span className="min-w-0">
                          {GLASS_SHORT_NAMES[glass]}
                          {glass === recommended.glass ? (
                            <>
                              {" "}
                              <span className="block text-ink-muted">Empfehlung</span>
                            </>
                          ) : null}
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              ) : null}
              {target ? (
                <CheckboxField
                  className="mt-3"
                  label={`Für alle ${target.label} merken`}
                  hint={describeRuleScope(target, glassInput)}
                  checked={values.rememberGlass}
                  onChange={(event) => set("rememberGlass", event.target.checked)}
                />
              ) : null}
            </>
          ) : (
            <p className="text-ink-muted">Sobald die Farbe gewählt ist, steht hier das passende Glas</p>
          )}
        </Card>

        <Card>
          <CardTitle>Bestand</CardTitle>
          <div data-field="stock" className="mt-3">
            {values.stock.length === 0 ? (
              <p className="text-ink-muted">Zurzeit liegt nirgends eine Flasche</p>
            ) : null}
            {values.stock.map((row, index) => (
              <div
                key={index}
                data-field={`stock.${index}`}
                className={index > 0 ? "mt-5 space-y-4 border-t border-line pt-5" : "space-y-4"}
              >
                <SelectField
                  label="Lagerort"
                  value={row.locationId}
                  onChange={(event) =>
                    setStock((rows) =>
                      rows.map((item, at) => (at === index ? { ...item, locationId: event.target.value } : item)),
                    )
                  }
                >
                  {locations.map((location) => (
                    <option
                      key={location.id}
                      value={location.id}
                      disabled={values.stock.some(
                        (other, at) => at !== index && other.locationId === location.id,
                      )}
                    >
                      {location.name}
                    </option>
                  ))}
                </SelectField>
                <Stepper
                  label="Anzahl Flaschen"
                  value={row.count}
                  onChange={(count) =>
                    setStock((rows) => rows.map((item, at) => (at === index ? { ...item, count } : item)))
                  }
                  invalid={Boolean(stockError(index))}
                  describedBy={stockError(index) ? `${formId}-stock-${index}` : undefined}
                />
                <TextField
                  label="Wo genau"
                  hint="Zum Beispiel Keller, Regal 2"
                  value={row.detail}
                  onChange={(event) =>
                    setStock((rows) =>
                      rows.map((item, at) => (at === index ? { ...item, detail: event.target.value } : item)),
                    )
                  }
                  maxLength={LIMITS.detail}
                  autoComplete="off"
                  autoCapitalize="sentences"
                  enterKeyHint="done"
                />
                <FieldError id={`${formId}-stock-${index}`} message={stockError(index)} />
                {values.stock.length > 1 ? (
                  <Button
                    variant="secondary"
                    className="w-full"
                    onClick={() => setStock((rows) => rows.filter((_, at) => at !== index))}
                  >
                    {`${locations.find((location) => location.id === row.locationId)?.name ?? "Diesen Ort"} entfernen`}
                  </Button>
                ) : null}
              </div>
            ))}
            <FieldError message={errors.stock} />
            {freeLocation ? (
              <Button
                variant="secondary"
                className="mt-5 w-full"
                onClick={() =>
                  setStock((rows) => [...rows, { locationId: freeLocation.id, count: "1", detail: "" }])
                }
              >
                {values.stock.length > 0 ? "Weiteren Ort hinzufügen" : "Lagerort hinzufügen"}
              </Button>
            ) : null}
          </div>
        </Card>

        <Card>
          <CardTitle>Gekauft oder geschenkt</CardTitle>
          <div className="mt-3 space-y-4">
            <ChoiceGroup
              legend="Gekauft oder geschenkt"
              legendHidden
              options={SOURCE_OPTIONS}
              value={values.sourceType}
              onChange={(sourceType) => set("sourceType", sourceType)}
            />
            {bought ? (
              <>
                <TextField
                  label="Gekauft bei"
                  field="purchasedAt"
                  value={values.purchasedAt}
                  onChange={(event) => set("purchasedAt", event.target.value)}
                  error={errors.purchasedAt}
                  maxLength={LIMITS.purchasedAt}
                  autoComplete="off"
                  autoCapitalize="words"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="next"
                />
                <TextField
                  label="Preis pro Flasche in CHF"
                  field="purchasePrice"
                  narrow
                  value={values.purchasePrice}
                  onChange={(event) => set("purchasePrice", event.target.value)}
                  error={errors.purchasePrice}
                  inputMode="decimal"
                  maxLength={12}
                  autoComplete="off"
                  enterKeyHint="done"
                  className="tabular-nums"
                />
              </>
            ) : (
              <TextField
                label="Geschenkt von"
                field="giftFrom"
                value={values.giftFrom}
                onChange={(event) => set("giftFrom", event.target.value)}
                error={errors.giftFrom}
                maxLength={LIMITS.giftFrom}
                autoComplete="off"
                autoCapitalize="words"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="done"
              />
            )}
          </div>
        </Card>

        <Card>
          <CardTitle>Bewertung und Notizen</CardTitle>
          <div className="mt-3 space-y-4">
            <RatingField value={values.rating} onChange={(rating) => set("rating", rating)} />
            <TextAreaField
              label="Notizen"
              field="notes"
              minLines={4}
              value={values.notes}
              onChange={(event) => set("notes", event.target.value)}
              error={errors.notes}
              maxLength={LIMITS.notes}
              autoComplete="off"
              autoCapitalize="sentences"
            />
          </div>
        </Card>

        <Card>
          <CardTitle>Wein-Info</CardTitle>
          {infoShown ? (
            <div className="mt-3 space-y-4">
              {values.infoAi ? (
                <p className="text-ink-muted">KI-Einschätzung. Du kannst jede Angabe ändern.</p>
              ) : null}
              <TextAreaField
                label="Beschreibung"
                field="infoDescription"
                mark={marked("infoDescription")}
                minLines={3}
                value={values.infoDescription}
                onChange={(event) => set("infoDescription", event.target.value)}
                error={errors.infoDescription}
                maxLength={LIMITS.infoDescription}
                autoComplete="off"
                autoCapitalize="sentences"
              />
              <TextField
                label="Serviertemperatur"
                hint="Zum Beispiel 16–18 °C"
                field="infoServingTemp"
                mark={marked("infoServingTemp")}
                value={values.infoServingTemp}
                onChange={(event) => set("infoServingTemp", event.target.value)}
                error={errors.infoServingTemp}
                maxLength={LIMITS.infoServingTemp}
                autoComplete="off"
                enterKeyHint="next"
              />
              <TextAreaField
                label="Dekantieren"
                hint="Zum Beispiel 1 Stunde oder nicht nötig"
                field="infoDecant"
                mark={marked("infoDecant")}
                minLines={1}
                value={values.infoDecant}
                onChange={(event) => set("infoDecant", event.target.value)}
                error={errors.infoDecant}
                maxLength={LIMITS.infoDecant}
                autoComplete="off"
                autoCapitalize="sentences"
              />
              <TextAreaField
                label="Passende Gerichte"
                hint="Mit Komma getrennt"
                field="infoFood"
                mark={marked("infoFood")}
                minLines={2}
                value={values.infoFood}
                onChange={(event) => set("infoFood", event.target.value)}
                error={errors.infoFood}
                maxLength={600}
                autoComplete="off"
                autoCapitalize="sentences"
              />
              <TextField
                label="Trinken ab"
                hint="Jahr"
                field="infoDrinkFrom"
                mark={marked("infoDrinkFrom")}
                narrow
                value={values.infoDrinkFrom}
                onChange={(event) => set("infoDrinkFrom", event.target.value)}
                error={errors.infoDrinkFrom}
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                autoComplete="off"
                enterKeyHint="next"
                className="tabular-nums"
              />
              <TextField
                label="Trinken bis"
                hint="Jahr"
                field="infoDrinkUntil"
                mark={marked("infoDrinkUntil")}
                narrow
                value={values.infoDrinkUntil}
                onChange={(event) => set("infoDrinkUntil", event.target.value)}
                error={errors.infoDrinkUntil}
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                autoComplete="off"
                enterKeyHint="done"
                className="tabular-nums"
              />
            </div>
          ) : (
            <>
              <p className="text-ink-muted">
                Beschreibung, Serviertemperatur, passende Gerichte und Trinkfenster. Nach dem
                Speichern kann die App sie für dich ergänzen.
              </p>
              <Button variant="secondary" className="mt-3 w-full" onClick={() => setInfoOpen(true)}>
                Wein-Info von Hand eintragen
              </Button>
            </>
          )}
        </Card>
      </fieldset>

      {!online ? (
        <Notice>
          Dein Handy hat gerade keine Verbindung. Deine Eingaben bleiben stehen. Speichern
          kannst du, sobald es wieder Netz hat.
        </Notice>
      ) : null}
      {message ? <Notice tone="error">{message}</Notice> : null}

      {duplicate ? (
        <DuplicateQuestion
          duplicate={duplicate}
          bottles={bottles}
          pending={saving}
          onAdd={() => addToDuplicate(duplicate)}
          onBack={() => setDuplicate(null)}
        />
      ) : null}

      <div className={duplicate ? "hidden" : "space-y-3"}>
        <Button ref={submitButton} type="submit" className="w-full" disabled={busy}>
          {saving ? (
            <>
              <SpinnerIcon className="size-6" />
              Wird gespeichert …
            </>
          ) : (
            "Speichern"
          )}
        </Button>
        <Confirm
          label="Abbrechen"
          variant="secondary"
          ask={dirty}
          question={
            editing
              ? "Änderungen verwerfen? Der Wein bleibt, wie er gespeichert ist."
              : "Eingaben verwerfen? Was du eingetippt hast, geht verloren."
          }
          confirmLabel="Ja, verwerfen"
          cancelLabel="Weiter bearbeiten"
          disabled={busy}
          onConfirm={cancel}
        />
      </div>
    </form>
  );
}

/** Knopf in der Meldung nach einem gescheiterten Schritt. Zählt erst einen Moment nach dem Erscheinen. */
function ScanRetry({ label, disabled, onRetry }: { label: string; disabled: boolean; onRetry: () => void }) {
  const settled = useSettled();
  return (
    <Button
      variant="secondary"
      className="mt-3 w-full"
      disabled={disabled}
      onClick={(event) => {
        if (settled(event)) onRetry();
      }}
    >
      {label}
    </Button>
  );
}

/**
 * «Diesen Wein hast du schon. Bestand erhöhen?» (SPEC §8). Die Frage steht dort, wo eben
 * «Speichern» angetippt wurde – ein Tipp auf eine der Antworten zählt darum erst nach
 * einem Moment.
 */
function DuplicateQuestion({
  duplicate,
  bottles,
  pending,
  onAdd,
  onBack,
}: {
  duplicate: DuplicateWine;
  bottles: number;
  pending: boolean;
  onAdd: () => void;
  onBack: () => void;
}) {
  const id = useId();
  const group = useRef<HTMLDivElement>(null);
  const settled = useSettled();

  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    group.current?.focus({ preventScroll: true });
    group.current?.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
  }, []);

  return (
    <div ref={group} tabIndex={-1} role="group" aria-labelledby={id} className="space-y-3">
      <div>
        <p id={id} className="text-xl font-medium">
          Diesen Wein hast du schon. Bestand erhöhen?
        </p>
        <p className="mt-1 text-ink-muted">
          {duplicate.title}: {formatBottles(duplicate.bottles)} im Keller.{" "}
          {bottles === 1 ? "Deine Flasche kommt dazu." : `Deine ${bottles} Flaschen kommen dazu.`}
        </p>
      </div>
      <Button
        className="w-full"
        disabled={pending}
        onClick={(event) => {
          if (settled(event)) onAdd();
        }}
      >
        {pending ? (
          <>
            <SpinnerIcon className="size-6" />
            Wird gespeichert …
          </>
        ) : (
          "Ja, Bestand erhöhen"
        )}
      </Button>
      <Button
        variant="secondary"
        className="w-full"
        disabled={pending}
        onClick={(event) => {
          if (settled(event)) onBack();
        }}
      >
        Nein, zurück zum Formular
      </Button>
    </div>
  );
}
