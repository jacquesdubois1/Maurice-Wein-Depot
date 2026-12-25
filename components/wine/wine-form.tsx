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
import { removeBoughtWish, saveWish } from "@/app/(app)/merkliste/actions";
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
import { glassFieldsFromEntry, sameGlassInput } from "@/lib/glass-ai";
import {
  GLASS_KEYS,
  GLASS_SHORT_NAMES,
  describeGlassSource,
  type GlassRule,
  type WineForGlass,
} from "@/lib/glasses";
import { canGoBackInApp } from "@/lib/leave";
import { photoUrl } from "@/lib/photo-urls";
import { applyScan, typedWine, type ScannedWine } from "@/lib/scan";
import { useHydrated } from "@/lib/use-hydrated";
import { useOnline } from "@/lib/use-online";
import { useSettled } from "@/lib/use-settled";
import { WINE_MESSAGES } from "@/lib/wine-errors";
import {
  INFO_FIELDS,
  LIMITS,
  NEW_WINE_DRAFT_KEY,
  NEW_WISH_DRAFT_KEY,
  emptyWineForm,
  formatDraftTime,
  glassInputFromForm,
  hasInfoValues,
  parseCount,
  parseDraft,
  parseWineForm,
  parseWishForm,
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
import { parseTaste } from "@/lib/taste";
import { COLOR_NAMES, formatBottles, originLine, wineFullName } from "@/lib/wine-text";
import { wishKind } from "@/lib/wish";

import { GlassName } from "./glass-name";
import { LabelPhoto } from "./label-photo";
import { MarketCard } from "./market-card";
import { useWebGlass } from "./use-web-glass";
import { WebSources } from "./web-sources";
import { RatingField } from "./rating";
import { PhotoButton, ScanChoice, ScanProgress, ScanStart } from "./scan-steps";
import { TasteProfile } from "./taste-profile";
import { useLabelScan } from "./use-label-scan";
import { SearchProgress, WineSearch } from "./wine-search";

type LocationOption = { id: string; name: string };

export type WineFormProps = {
  locations: LocationOption[];
  rules: GlassRule[];
  /** Bearbeiten: der Wein, wie er gespeichert ist. Ohne diese Angabe: neuer Wein. */
  editing?: {
    id: string;
    values: WineFormValues;
    baseline: StockBaseline[];
  };
  /**
   * Hat die KI das Glas des gespeicherten oder gemerkten Weins gewählt: ihre Antwort und die
   * Angaben, zu denen sie gehört. Sie gilt weiter, solange sich daran nichts ändert.
   */
  aiGlass?: { fields: GlassFields; input: WineForGlass } | null;
  /** Signierte Adressen der Fotos, die der Server schon kennt (Pfad → Adresse) */
  photoUrls?: Record<string, string>;
  /**
   * «wishlist»: das kurze Formular der Merkliste (SPEC §8). Nur der Name muss sein; es gibt
   * keinen Bestand, dafür «wo entdeckt», den gesehenen Preis und einen eigenen Shop-Link.
   */
  target?: "cellar" | "wishlist";
  /**
   * «Gekauft → in den Keller» (SPEC §8): der gemerkte Wein, mit dessen Angaben das
   * Formular beginnt. Nach dem Speichern fragt es, ob er von der Merkliste verschwinden soll.
   */
  fromWish?: { id: string; values: WineFormValues };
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
function readDraft(key: string, locationIds: readonly string[]) {
  try {
    return parseDraft(window.localStorage.getItem(key), locationIds);
  } catch {
    return null;
  }
}

function writeDraft(key: string, values: WineFormValues, empty: WineFormValues) {
  try {
    if (sameFormValues(values, empty)) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, serializeDraft(values, new Date()));
  } catch {
    // Dann ist der Entwurf nur nicht gesichert.
  }
}

function clearDraft(key: string) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // nichts zu tun
  }
}

/** Felder, die im kurzen Formular der Merkliste hinter «Weitere Angaben» stehen. */
const MORE_FIELDS = [
  "color",
  "sparkling",
  "sweet",
  "oaked",
  "country",
  "region",
  "appellation",
  "grapes",
  "infoDescription",
  "infoServingTemp",
  "infoDecant",
  "infoFood",
  "infoTaste",
  "infoDrinkFrom",
  "infoDrinkUntil",
] as const;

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

function Fields({ locations, rules, editing, aiGlass, photoUrls, target: kind = "cellar", fromWish: wishAtStart }: WineFormProps) {
  const router = useRouter();
  // Fest wie der übrige Stand beim Öffnen: Verschwindet der Eintrag nach dem Speichern von
  // der Merkliste, bleibt das Formular bis zum Verlassen, was es war.
  const [fromWish] = useState(wishAtStart);
  const formId = useId();
  const online = useOnline();
  const wish = kind === "wishlist";
  // Die Merkliste kennt keinen Bestand und damit keine Lagerorte.
  const locationIds = useMemo(() => (wish ? [] : locations.map((location) => location.id)), [locations, wish]);
  const draftKey = wish ? NEW_WISH_DRAFT_KEY : NEW_WINE_DRAFT_KEY;
  // Ein Entwurf wird nur beim gewöhnlichen Erfassen gesichert.
  const drafting = !editing && !fromWish;

  // Stand beim Öffnen. Er bleibt fest, auch wenn die Seite im Hintergrund neue Daten
  // bekommt: «Unverändert» und der Bestand zum Vergleich beziehen sich immer auf ihn.
  const [start] = useState(() => {
    if (editing) {
      return { values: editing.values, pristine: editing.values, baseline: editing.baseline, draft: null };
    }
    if (fromWish) {
      return { values: fromWish.values, pristine: fromWish.values, baseline: [] as StockBaseline[], draft: null };
    }
    const pristine = emptyWineForm(locationIds);
    const draft = readDraft(draftKey, locationIds);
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
  const [step, setStep] = useState<"start" | "search" | "form">(
    editing || fromWish || start.draft ? "form" : "start",
  );
  // Erfassen ohne Foto: was ins Suchfeld getippt wurde.
  const [query, setQuery] = useState("");
  const [infoOpen, setInfoOpen] = useState(hasInfoValues(start.values));
  // Merkliste: Art, Herkunft und Wein-Info stehen hinter «Weitere Angaben» (kurzes Formular).
  const [moreOpen, setMoreOpen] = useState(false);
  const [duplicate, setDuplicate] = useState<DuplicateWine | null>(null);
  // «Gekauft → in den Keller»: Der Wein ist gespeichert, jetzt die Frage zur Merkliste.
  const [stored, setStored] = useState<{ wineId: string } | null>(null);
  // Der eben gelesene Wein: Zu ihm sucht die App Preis und Bewertung und, wenn nötig, das Glas.
  const [scanned, setScanned] = useState<{ wine: ScannedWine; run: number } | null>(null);
  const [signed, setSigned] = useState<Record<string, string>>(photoUrls ?? {});
  const saving = pending || done === "saved";
  const busy = pending || done !== null;

  // Foto des gespeicherten Weins: Es wird erst beim Speichern ersetzt.
  // Dasselbe gilt für das Foto eines gemerkten Weins, der in den Keller kommt.
  const savedPhoto = editing || fromWish ? start.values.photoPath : "";
  const scan = useLabelScan({
    scan: !editing,
    photoPath: values.photoPath,
    savedPath: savedPhoto,
    onPhoto: (path) => setValues((current) => ({ ...current, photoPath: path })),
    onWine: (wine: ScannedWine) => {
      setStep("form");
      setValues((current) => applyScan(current, wine));
      setErrors({});
      setScanned((last) => (wine.name ? { wine, run: (last?.run ?? 0) + 1 } : null));
      if (wine.info) setInfoOpen(true);
    },
  });
  const phase = scan.state.phase;

  const form = useRef<HTMLFormElement>(null);
  const submitButton = useRef<HTMLButtonElement>(null);
  const lastSaved = useRef(start.values);

  // Entwurf sichern (SPEC §8): Jede Änderung liegt sofort im Speicher des Handys.
  useEffect(() => {
    if (!drafting || values === lastSaved.current) return;
    lastSaved.current = values;
    writeDraft(draftKey, values, start.pristine);
  }, [drafting, draftKey, values, start]);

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
  const view = stored ? "stored" : phase === "idle" ? step : phase;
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

  /** Fehler zeigen und zum ersten betroffenen Feld gehen – auch wenn es eingeklappt war. */
  function showErrors(found: WineFormErrors) {
    const keys = Object.keys(found);
    setErrors(found);
    setFocusRequest({ keys });
    if (keys.some((key) => key.startsWith("info"))) setInfoOpen(true);
    if (keys.some((key) => (MORE_FIELDS as readonly string[]).includes(key))) setMoreOpen(true);
  }

  /** Unter dieser Adresse liegen die Seiten dessen, was das Formular speichert. */
  const home = wish ? "/merkliste" : "/wein";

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

    const currentYear = new Date().getFullYear();
    const parsed = wish
      ? parseWishForm(values, { currentYear })
      : parseWineForm(values, { mode: editing ? "edit" : "create", locationIds, currentYear });
    if (!parsed.ok) {
      showErrors(parsed.errors);
      setMessage(WINE_MESSAGES.checkFields);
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
      const glassEntry = knownGlass?.glass_match ?? null;
      const changed = editing
        ? {
            photo: values.photoPath !== start.values.photoPath,
            info: !sameInfo(values, start.values) || values.infoAi !== start.values.infoAi,
          }
        : undefined;
      try {
        result = wish
          ? await saveWish({ id: editing?.id ?? null, values, changed, glassEntry })
          : await saveWine({ id: editing?.id ?? null, values, baseline: start.baseline, changed, glassEntry });
      } catch (error) {
        unstable_rethrow(error);
        result = { ok: false, errors: {}, message: WINE_MESSAGES.unreachable };
      }

      if (result.ok) {
        const saved = result;
        if (drafting) clearDraft(draftKey);
        startTransition(() => {
          if (fromWish) {
            // Der Wein ist im Keller. Bevor es zu seiner Seite geht: die Frage zur Merkliste.
            setStored({ wineId: saved.id });
            return;
          }
          setDone("saved");
          // Neuer Wein: weiter zu seiner Seite. Geändert: zurück zur Seite des Weins.
          if (editing) leave(`${home}/${saved.id}`);
          else router.replace(`${home}/${saved.id}`);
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
        showErrors(failure.errors);
        setMessage(failure.message ?? WINE_MESSAGES.checkFields);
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
        if (drafting) clearDraft(draftKey);
        startTransition(() => {
          if (fromWish) {
            setStored({ wineId: saved.id });
            return;
          }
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
    clearDraft(draftKey);
    scan.clearNote();
    setValues(start.pristine);
    setErrors({});
    setMessage(null);
    setDraftNote(null);
    setDuplicate(null);
    setInfoOpen(false);
    setQuery("");
    setStep("start");
  }

  function cancel() {
    dropPhoto();
    if (drafting) clearDraft(draftKey);
    setDone("cancelled");
    if (editing) leave(`${home}/${editing.id}`);
    else if (fromWish) leave(`/merkliste/${fromWish.id}`);
    else leave(wish ? "/merkliste" : "/");
  }

  /** Ein Foto wurde aufgenommen oder gewählt: Ab jetzt geht es im Formular weiter. */
  function handleFile(file: File) {
    setStep("form");
    setDuplicate(null);
    void scan.pick(file);
  }

  /** «Selbst ausfüllen»: Was schon ins Suchfeld getippt wurde, steht als Name da. */
  function fillByHand() {
    scan.clearNote();
    const typed = typedWine(query);
    if (typed.name) setValues((current) => (current.name ? current : { ...current, ...typed }));
    setStep("form");
  }

  // --- Glas: live aus dem, was gerade im Formular steht (SPEC §7) ---
  const glassInput = glassInputFromForm(values);
  const web = useWebGlass(scanned, values.color, rules);
  // Was die KI zu genau diesem Wein gesagt hat: eben im Internet gefunden oder schon gespeichert.
  const webFields = web.phase === "found" ? glassFieldsFromEntry(web.found.matchedEntry) : null;
  const knownGlass = !glassInput
    ? null
    : web.phase === "found" && sameGlassInput(web.input, glassInput)
      ? webFields
      : aiGlass && sameGlassInput(aiGlass.input, glassInput)
        ? aiGlass.fields
        : null;
  const recommended = glassInput ? recommendWithKnown(glassInput, rules, knownGlass) : null;
  const manual =
    recommended !== null &&
    isManualChoice({ glass: values.glass, remember: false }, recommended.glass);
  const shownGlass = recommended ? (values.glass !== "" && manual ? values.glass : recommended.glass) : null;
  const target = manual && glassInput ? ruleTarget(glassInput, rules) : null;

  // Nach einem Scan: was die Suche im Internet zum Glas ergeben hat, mit Quellen.
  const undecided = recommended?.source === "standard" || recommended?.source === "ki";
  const webNote =
    web.phase === "searching" && undecided ? (
      <p className="mt-2 flex items-center gap-3 text-ink-muted">
        <SpinnerIcon className="size-6 shrink-0" />
        Das Glas wird im Internet nachgeschlagen …
      </p>
    ) : web.phase === "found" && knownGlass === webFields ? (
      <div className="mt-2">
        {web.found.reason ? <p>{web.found.reason}</p> : null}
        <WebSources sources={web.found.sources} suggestions={web.found.suggestions} />
      </div>
    ) : null;

  const bought = values.sourceType === "gekauft";
  const dirty = !sameFormValues(values, start.pristine);
  const stockError = (index: number) => errors[`stock.${index}`];
  const infoShown = infoOpen || hasInfoValues(values);
  const bottles = values.stock.reduce((sum, row) => sum + (parseCount(row.count) ?? 0), 0);

  // Merkliste: was hinter «Weitere Angaben» schon steht (zum Beispiel vom Etikett gelesen).
  const moreSummary = wish
    ? [
        wishKind({ color: values.color || null, sparkling: values.sparkling, sweet: values.sweet }),
        originLine({ appellation: values.appellation, region: values.region, country: values.country }),
        values.grapes.trim(),
        hasInfoValues(values) ? "Wein-Info" : "",
      ]
        .filter(Boolean)
        .join(" · ")
    : "";

  const artCard = (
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
  );

  const originCard = (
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
  );

  const notesCard = (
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
  );

  const infoCard = (
    <Card>
      <CardTitle>Wein-Info</CardTitle>
      {infoShown ? (
        <div className="mt-3 space-y-4">
          {values.infoAi ? (
            <p className="text-ink-muted">KI-Einschätzung. Du kannst jede Angabe ändern.</p>
          ) : null}
          <TasteProfile taste={parseTaste(values.infoTaste)} />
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
  );

  // --- Nach «Gekauft → in den Keller»: die Frage zur Merkliste (SPEC §8) ---
  if (stored && fromWish) {
    return (
      <BoughtQuestion
        wishId={fromWish.id}
        name={wineFullName({
          producer: fromWish.values.producer.trim() || null,
          name: fromWish.values.name,
          vintage: null,
        })}
        onDone={() => router.replace(`/wein/${stored.wineId}`)}
      />
    );
  }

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
    return <ScanChoice wines={scan.state.wines} from={scan.state.from} onChoose={scan.choose} />;
  }
  if (scan.state.phase === "searching") {
    return <SearchProgress query={scan.state.query} onCancel={scan.skip} />;
  }
  if (step === "start") {
    return <ScanStart online={online} onFile={handleFile} onSearch={() => setStep("search")} />;
  }
  if (step === "search") {
    return (
      <WineSearch
        query={query}
        note={scan.note}
        online={online}
        onQuery={setQuery}
        onSearch={scan.search}
        onManual={fillByHand}
        onBack={() => {
          scan.clearNote();
          setStep("start");
        }}
      />
    );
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
      ) : fromWish ? (
        <Notice>Die Angaben kommen von deiner Merkliste. Wähle Lagerort und Anzahl, dann speichere.</Notice>
      ) : editing ? null : (
        <p className="text-ink-muted">
          {wish
            ? "Nur der Name muss sein. Alles andere kannst du später ergänzen."
            : "Nur der Name und die Farbe müssen sein. Alles andere kannst du später ergänzen."}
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

        {scanned?.wine.name ? (
          <MarketCard
            key={scanned.run}
            auto
            wine={{
              producer: scanned.wine.producer,
              name: scanned.wine.name,
              vintage: scanned.wine.vintage,
              appellation: scanned.wine.appellation,
            }}
          />
        ) : null}

        {wish && webNote && recommended ? (
          <Card>
            <CardTitle>Glas</CardTitle>
            <div aria-live="polite">
              {web.phase === "found" ? (
                <>
                  <p className="text-xl font-medium">
                    <GlassName glass={recommended.glass} />
                  </p>
                  <p className="text-ink-muted">{describeGlassSource(recommended.source, recommended.match)}</p>
                </>
              ) : null}
              {webNote}
            </div>
          </Card>
        ) : null}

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

        {wish ? (
          <>
            <Card>
              <CardTitle>Entdeckt</CardTitle>
              <div className="mt-3 space-y-4">
                <TextField
                  label="Wo entdeckt"
                  hint="Zum Beispiel ein Restaurant oder bei Freunden"
                  field="purchasedAt"
                  value={values.purchasedAt}
                  onChange={(event) => set("purchasedAt", event.target.value)}
                  error={errors.purchasedAt}
                  maxLength={LIMITS.purchasedAt}
                  autoComplete="off"
                  autoCapitalize="sentences"
                  enterKeyHint="next"
                />
                <TextField
                  label="Preis in CHF"
                  hint="Was die Flasche dort gekostet hat"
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
                <TextField
                  label="Shop-Link"
                  hint="Adresse einer Webseite, auf der es den Wein gibt"
                  field="buyUrl"
                  value={values.buyUrl}
                  onChange={(event) => set("buyUrl", event.target.value)}
                  error={errors.buyUrl}
                  type="url"
                  inputMode="url"
                  maxLength={LIMITS.buyUrl}
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="done"
                />
              </div>
            </Card>

            {notesCard}

            <Card>
              <CardTitle>Weitere Angaben</CardTitle>
              <p className={moreSummary ? "" : "text-ink-muted"}>
                {moreSummary || "Farbe, Herkunft, Rebsorten und Wein-Info"}
              </p>
              <Button
                variant="secondary"
                className="mt-3 w-full"
                aria-expanded={moreOpen}
                onClick={() => setMoreOpen((open) => !open)}
              >
                {moreOpen ? "Weitere Angaben ausblenden" : moreSummary ? "Weitere Angaben prüfen" : "Weitere Angaben eintragen"}
              </Button>
            </Card>

            {moreOpen ? (
              <>
                {artCard}

                {originCard}

                {infoCard}
              </>
            ) : null}
          </>
        ) : (
          <>
            {artCard}

            {originCard}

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
                          ? web.phase === "searching"
                            ? "Nicht auf Riedels Liste"
                            : "Nicht auf Riedels Liste. Beim Speichern sucht die App das ähnlichste Glas."
                          : describeGlassSource(recommended.source, recommended.match)}
                    </p>
                    {webNote}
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
                  ) : manual && recommended.source === "riedel_liste" ? (
                    <p className="mt-3 text-ink-muted">Gilt nur für diesen Wein. Für andere zählt Riedels Liste.</p>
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

            {notesCard}

            {infoCard}
          </>
        )}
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
              : fromWish
                ? "Änderungen verwerfen? Der Wein bleibt auf der Merkliste."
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
 * «Gekauft → in den Keller» (SPEC §8): Der Wein ist im Keller gespeichert. Jetzt die
 * Rückfrage, ob er von der Merkliste verschwinden soll. Die Frage steht dort, wo eben
 * «Speichern» angetippt wurde – ein Tipp auf eine Antwort zählt erst nach einem Moment.
 */
function BoughtQuestion({ wishId, name, onDone }: { wishId: string; name: string; onDone: () => void }) {
  const id = useId();
  const group = useRef<HTMLDivElement>(null);
  const settled = useSettled();
  const [pending, startTransition] = useTransition();
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    group.current?.focus({ preventScroll: true });
  }, []);

  function remove() {
    if (pending || leaving) return;
    if (!navigator.onLine) {
      setError(WINE_MESSAGES.unreachable);
      return;
    }
    setError(null);
    startTransition(async () => {
      let message: string | null = null;
      try {
        const result = await removeBoughtWish(wishId);
        if (!result.ok) message = result.message;
      } catch (thrown) {
        unstable_rethrow(thrown);
        message = WINE_MESSAGES.unreachable;
      }
      startTransition(() => {
        if (message) {
          setError(message);
          return;
        }
        setLeaving(true);
        onDone();
      });
    });
  }

  const busy = pending || leaving;
  return (
    <div ref={group} tabIndex={-1} role="group" aria-labelledby={id} className="space-y-5 outline-none">
      <div>
        <h2 id={id} className="text-xl font-medium">
          Der Wein ist im Keller. Von der Merkliste entfernen?
        </h2>
        <p className="mt-1 text-ink-muted">«{name}» steht noch auf deiner Merkliste.</p>
      </div>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className="space-y-3">
        {/* Beide Antworten gleich gewichtet: Keine gefüllte Schaltfläche für etwas, das entfernt. */}
        <Button
          variant="secondary"
          className="w-full"
          disabled={busy}
          onClick={(event) => {
            if (settled(event)) remove();
          }}
        >
          {pending ? (
            <>
              <SpinnerIcon className="size-6" />
              Wird entfernt …
            </>
          ) : (
            "Ja, von der Merkliste entfernen"
          )}
        </Button>
        <Button
          variant="secondary"
          className="w-full"
          disabled={busy}
          onClick={(event) => {
            if (!settled(event)) return;
            setLeaving(true);
            onDone();
          }}
        >
          Nein, auf der Merkliste lassen
        </Button>
      </div>
    </div>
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
