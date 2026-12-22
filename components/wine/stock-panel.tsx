"use client";

import { unstable_rethrow } from "next/navigation";
import {
  useEffect,
  useLayoutEffect,
  useOptimistic,
  useState,
  useTransition,
  type FormEvent,
} from "react";

import { changeStock, moveStock, type ActionResult } from "@/app/(app)/wein/actions";
import { MinusIcon, PlusIcon, SpinnerIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { SelectField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { STEP_BUTTON_COMPACT, Stepper } from "@/components/ui/stepper";
import { WINE_MESSAGES } from "@/lib/wine-errors";
import { parseCount } from "@/lib/wine-form";
import { formatBottles } from "@/lib/wine-text";

export type StockPanelRow = {
  locationId: string;
  name: string;
  count: number;
  detail: string | null;
};

/** So lange bleibt «Rückgängig» nach dem Entnehmen stehen (SPEC §8: «einige Sekunden»). */
const UNDO_MS = 10_000;

/**
 * So viel Platz braucht der Hinweis «Rückgängig» über der Tab-Leiste: 16 px Abstand,
 * bis 72 px für den Hinweis selbst, 8 px Luft zur Zeile darüber.
 */
const UNDO_ROOM = 96;

type Undo = { locationId: string; name: string; count: number; onTop: boolean };

/**
 * Läge der Hinweis unten auf den Knöpfen, die gerade bedient werden? Dann erscheint er
 * oben. Sonst wäre die Zahl verdeckt, die sich eben geändert hat, und beim zweiten «−»
 * geriete «Rückgängig» unter den Finger.
 */
function undoWouldCover(button: HTMLElement) {
  const tabBar = document.querySelector("nav");
  const floor = tabBar ? tabBar.getBoundingClientRect().top : window.innerHeight;
  return button.getBoundingClientRect().bottom > floor - UNDO_ROOM;
}

/**
 * Bestand eines Weins: pro Lagerort eine Zeile mit «−» und «+», nach «−» für einige
 * Sekunden «Rückgängig», dazu «Flaschen verschieben».
 *
 * Die Zahl springt beim Antippen sofort um; gezählt wird in der Datenbank. Schlägt die
 * Buchung fehl, steht wieder die alte Zahl da und darunter, warum.
 */
export function StockPanel({ wineId, rows }: { wineId: string; rows: StockPanelRow[] }) {
  const [shown, applyChange] = useOptimistic(
    rows,
    (state, change: { locationId: string; delta: number }) =>
      state.map((row) =>
        row.locationId === change.locationId
          ? { ...row, count: Math.max(0, row.count + change.delta) }
          : row,
      ),
  );
  const [, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [undo, setUndo] = useState<Undo | null>(null);
  const [moving, setMoving] = useState(false);
  const [moved, setMoved] = useState<string | null>(null);

  const total = shown.reduce((sum, row) => sum + row.count, 0);
  const canMove = shown.length > 1 && total > 0;

  // «Rückgängig» verschwindet von selbst. Jedes weitere «−» lässt die Frist neu laufen.
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [undo]);

  // Offene Rückmeldungen gehören zum Moment: Wer die Seite verlässt und zurückkommt,
  // sieht nur den Bestand.
  useLayoutEffect(
    () => () => {
      setUndo(null);
      setMoving(false);
      setMoved(null);
      setError(null);
    },
    [],
  );

  function book(row: StockPanelRow, delta: number) {
    startTransition(async () => {
      applyChange({ locationId: row.locationId, delta });
      let result: ActionResult;
      try {
        result = await changeStock(wineId, row.locationId, delta);
      } catch (thrown) {
        unstable_rethrow(thrown);
        result = { ok: false, message: WINE_MESSAGES.unreachable };
      }
      if (!result.ok) {
        const { message } = result;
        startTransition(() => {
          setError(message);
          setUndo(null);
        });
      }
    });
  }

  function change(row: StockPanelRow, delta: 1 | -1, button: HTMLElement) {
    setError(null);
    setMoved(null);
    if (!navigator.onLine) {
      setError(WINE_MESSAGES.unreachable);
      return;
    }
    if (delta < 0) {
      const onTop = undoWouldCover(button);
      // Mehrmals «−» am selben Ort zählt zusammen: ein «Rückgängig» für alle.
      setUndo((current) => ({
        locationId: row.locationId,
        name: row.name,
        count: (current?.locationId === row.locationId ? current.count : 0) + 1,
        onTop,
      }));
    } else {
      // Wer selbst wieder dazulegt, hat einen Teil schon rückgängig gemacht.
      setUndo((current) =>
        current?.locationId !== row.locationId
          ? current
          : current.count > 1
            ? { ...current, count: current.count - 1 }
            : null,
      );
    }
    book(row, delta);
  }

  function undoRemoval() {
    if (!undo) return;
    const row = shown.find((item) => item.locationId === undo.locationId);
    setUndo(null);
    setError(null);
    if (!row) return;
    if (!navigator.onLine) {
      setError(WINE_MESSAGES.unreachable);
      return;
    }
    book(row, undo.count);
  }

  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-medium text-ink-muted">Bestand</h2>
        <p className="text-lg tabular-nums">{formatBottles(total)}</p>
      </div>

      <ul className="mt-1 divide-y divide-line">
        {shown.map((row) => (
          <li key={row.locationId} className="py-3">
            {/* Hat ein langer Name neben den Knöpfen keinen Platz, rücken sie in die Zeile darunter. */}
            <div className="flex flex-wrap items-center justify-end gap-2 min-[360px]:gap-x-3">
              <p className="min-w-0 flex-auto text-lg">{row.name}</p>
              <div className="flex items-center gap-2 min-[360px]:gap-3">
                <button
                  type="button"
                  aria-label={`Eine Flasche in ${row.name} entnehmen`}
                  className={STEP_BUTTON_COMPACT}
                  disabled={row.count === 0}
                  onClick={(event) => change(row, -1, event.currentTarget)}
                >
                  <MinusIcon className="size-6" />
                </button>
                <p
                  aria-label={`${formatBottles(row.count)} in ${row.name}`}
                  className="min-w-10 text-center text-2xl tabular-nums"
                >
                  {row.count}
                </p>
                <button
                  type="button"
                  aria-label={`Eine Flasche in ${row.name} dazulegen`}
                  className={STEP_BUTTON_COMPACT}
                  onClick={(event) => change(row, 1, event.currentTarget)}
                >
                  <PlusIcon className="size-6" />
                </button>
              </div>
            </div>
            {row.detail ? <p className="mt-1 text-ink-muted">{row.detail}</p> : null}
          </li>
        ))}
      </ul>

      {total === 0 ? (
        <p className="mt-1 text-ink-muted">
          Ausgetrunken. Der Wein bleibt gespeichert und erscheint im Keller unter «Ausgetrunkene anzeigen».
        </p>
      ) : null}

      {error ? (
        <Notice tone="error" className="mt-3">
          {error}
        </Notice>
      ) : null}
      {moved ? <Notice className="mt-3">{moved}</Notice> : null}

      {moving && canMove ? (
        <MoveForm
          wineId={wineId}
          rows={shown}
          onCancel={() => setMoving(false)}
          onDone={(text) => {
            setMoving(false);
            setMoved(text);
          }}
          onStale={(message) => {
            // Der Bestand war überholt und ist neu geladen: zurück zu den Zeilen.
            setMoving(false);
            setError(message);
          }}
        />
      ) : canMove ? (
        <Button
          variant="secondary"
          className="mt-3 w-full"
          onClick={() => {
            setMoving(true);
            setMoved(null);
            setError(null);
          }}
        >
          Flaschen verschieben
        </Button>
      ) : null}

      {undo ? (
        // Wie auf Android üblich unten über der Tab-Leiste: in Reichweite des Daumens, und
        // nichts auf der Seite verschiebt sich. Nur wenn er dort die bediente Zeile
        // verdecken würde, steht er oben unter der Kopfzeile (im Querformat am oberen Rand).
        <div
          className={`pointer-events-none fixed inset-x-0 z-10 ${
            undo.onTop
              ? "top-[calc(env(safe-area-inset-top)+4.5rem)] short:top-[calc(env(safe-area-inset-top)+0.5rem)]"
              : "bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] short:bottom-[calc(env(safe-area-inset-bottom)+4.5rem)]"
          }`}
        >
          <div className="mx-auto max-w-xl px-safe-4">
            <div
              role="status"
              className="pointer-events-auto flex items-center gap-3 rounded-[2rem] bg-ink p-2 text-white shadow-float"
            >
              {/* Der Ort steht nur da, wo er neben dem Knopf Platz hat. Vorgelesen wird er immer. */}
              <p className="min-w-0 flex-1 px-2">
                {formatBottles(undo.count)}
                <span className="sr-only min-[480px]:not-sr-only"> in {undo.name}</span> entnommen
              </p>
              <button
                type="button"
                onClick={undoRemoval}
                className="press flex min-h-12 shrink-0 select-none items-center justify-center rounded-full border border-white px-4 font-medium [--press-light:rgb(255_255_255/0.4)] focus-visible:outline-white"
              >
                Rückgängig
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

/** «Flaschen verschieben»: von Ort, nach Ort, Anzahl (SPEC §8). */
function MoveForm({
  wineId,
  rows,
  onCancel,
  onDone,
  onStale,
}: {
  wineId: string;
  rows: StockPanelRow[];
  onCancel: () => void;
  onDone: (text: string) => void;
  onStale: (message: string) => void;
}) {
  const [chosenFrom, setChosenFrom] = useState("");
  const [chosenTo, setChosenTo] = useState("");
  const [count, setCount] = useState("1");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // «Von» und «Nach» folgen dem Bestand, wie er gerade ist: Wählbar ist als Ausgangsort
  // nur, wo Flaschen liegen, und nie zweimal derselbe Ort.
  const sources = rows.filter((row) => row.count > 0);
  const from = sources.find((row) => row.locationId === chosenFrom) ?? sources[0];
  const targets = rows.filter((row) => row.locationId !== from?.locationId);
  const to = targets.find((row) => row.locationId === chosenTo) ?? targets[0];
  const available = from?.count ?? 0;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (pending || !from || !to) return;
    const amount = parseCount(count);
    if (amount === null || amount < 1) {
      setError("Bitte gib an, wie viele Flaschen es sind. Mindestens eine.");
      return;
    }
    if (amount > available) {
      setError(
        available === 1
          ? `In ${from.name} liegt nur 1 Flasche.`
          : `In ${from.name} liegen nur ${available} Flaschen.`,
      );
      return;
    }
    if (!navigator.onLine) {
      setError(WINE_MESSAGES.unreachable);
      return;
    }
    setError(null);

    startTransition(async () => {
      let result: ActionResult;
      try {
        result = await moveStock(wineId, from.locationId, to.locationId, amount);
      } catch (thrown) {
        unstable_rethrow(thrown);
        result = { ok: false, message: WINE_MESSAGES.unreachable };
      }
      if (result.ok) {
        startTransition(() => onDone(`${formatBottles(amount)} von ${from.name} nach ${to.name} verschoben.`));
      } else {
        const { message, stale } = result;
        startTransition(() => (stale ? onStale(message) : setError(message)));
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-3 space-y-4 border-t border-line pt-4">
      <h3 className="text-lg font-medium">Flaschen verschieben</h3>
      <SelectField
        label="Von"
        value={from?.locationId ?? ""}
        disabled={pending}
        onChange={(event) => {
          setChosenFrom(event.target.value);
          setError(null);
        }}
      >
        {sources.map((row) => (
          <option key={row.locationId} value={row.locationId}>
            {`${row.name} (${formatBottles(row.count)})`}
          </option>
        ))}
      </SelectField>
      <SelectField
        label="Nach"
        value={to?.locationId ?? ""}
        disabled={pending}
        onChange={(event) => {
          setChosenTo(event.target.value);
          setError(null);
        }}
      >
        {targets.map((row) => (
          <option key={row.locationId} value={row.locationId}>
            {row.name}
          </option>
        ))}
      </SelectField>
      <Stepper
        label="Anzahl Flaschen"
        value={count}
        min={1}
        max={Math.max(1, available)}
        disabled={pending}
        invalid={Boolean(error)}
        onChange={(value) => {
          setCount(value);
          setError(null);
        }}
      />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className="space-y-3">
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? (
            <>
              <SpinnerIcon className="size-6" />
              Wird verschoben …
            </>
          ) : (
            "Verschieben"
          )}
        </Button>
        <Button variant="secondary" className="w-full" disabled={pending} onClick={onCancel}>
          Abbrechen
        </Button>
      </div>
    </form>
  );
}
