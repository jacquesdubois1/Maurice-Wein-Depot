"use client";

import { unstable_rethrow } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";

import { moveWishToCellar } from "@/app/(app)/merkliste/actions";
import type { ActionResult } from "@/app/(app)/wein/actions";
import { SpinnerIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { ChoiceGroup } from "@/components/ui/choice";
import { SelectField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { Stepper } from "@/components/ui/stepper";
import type { WineColor } from "@/lib/glasses";
import { WINE_MESSAGES } from "@/lib/wine-errors";
import { COLORS, parseCount } from "@/lib/wine-form";
import { COLOR_NAMES } from "@/lib/wine-text";
import type { WishCard } from "@/lib/wish";

/**
 * «In den Keller» in der Karte eines gekauften Weins: Lagerort (der erste ist vorgeschlagen)
 * und Anzahl Flaschen. Fehlt beim Wein die Farbe, wird sie hier erfragt – ohne sie gibt es
 * im Keller weder Kategorie noch Glas.
 */
export function MoveToCellar({
  wish,
  locations,
  onCancel,
  onDone,
  onStale,
}: {
  wish: WishCard;
  locations: { id: string; name: string }[];
  onCancel: () => void;
  onDone: (count: number, place: string) => void;
  onStale: (message: string) => void;
}) {
  const [locationId, setLocationId] = useState(locations[0]?.id ?? "");
  const [count, setCount] = useState("1");
  const [color, setColor] = useState<WineColor | "">("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // Das Formular öffnet sich in der Karte: ganz ins Bild rollen, auch bei der untersten.
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    form.current?.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
  }, []);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    const amount = parseCount(count);
    const place = locations.find((location) => location.id === locationId);
    if (amount === null || amount < 1) {
      setError("Bitte gib an, wie viele Flaschen es sind. Mindestens eine.");
      return;
    }
    if (!place) {
      setError(WINE_MESSAGES.locationGone);
      return;
    }
    if (!wish.color && !color) {
      setError("Bitte wähle die Farbe des Weins.");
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
        result = await moveWishToCellar({ wishId: wish.id, locationId, count: amount, color: color || undefined });
      } catch (thrown) {
        unstable_rethrow(thrown);
        result = { ok: false, message: WINE_MESSAGES.unreachable };
      }
      startTransition(() => {
        if (result.ok) onDone(amount, place.name);
        else if (result.stale) onStale(result.message);
        else setError(result.message);
      });
    });
  }

  return (
    <form ref={form} data-move-form onSubmit={handleSubmit} noValidate className="scroll-mb-28 space-y-4 border-t border-line pt-4">
      {locations.length > 1 ? (
        <SelectField
          label="Lagerort"
          value={locationId}
          disabled={pending}
          onChange={(event) => setLocationId(event.target.value)}
        >
          {locations.map((location) => (
            <option key={location.id} value={location.id}>
              {location.name}
            </option>
          ))}
        </SelectField>
      ) : null}
      {wish.color ? null : (
        <ChoiceGroup
          legend="Farbe"
          options={COLORS.map((value) => ({ value, label: COLOR_NAMES[value] }))}
          value={color}
          onChange={setColor}
          disabled={pending}
        />
      )}
      <Stepper label="Anzahl Flaschen" value={count} min={1} disabled={pending} onChange={setCount} />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className="space-y-3">
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? (
            <>
              <SpinnerIcon className="size-6" />
              Wird eingelagert …
            </>
          ) : (
            "In den Keller legen"
          )}
        </Button>
        <Button variant="secondary" className="w-full" disabled={pending} onClick={onCancel}>
          Abbrechen
        </Button>
      </div>
    </form>
  );
}
