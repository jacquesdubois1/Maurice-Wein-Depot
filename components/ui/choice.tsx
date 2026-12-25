import { useId, type ReactNode } from "react";

import { FieldError } from "@/components/ui/field";
import { CHIP, CHIP_OFF } from "@/components/ui/filter-chips";

/**
 * Auswahl aus wenigen Möglichkeiten, nebeneinander als gleich breite Felder
 * (z. B. Rot / Weiss / Rosé). Dahinter stehen gewöhnliche Auswahlknöpfe: Tastatur
 * und Bedienungshilfen funktionieren wie gewohnt. Eine weinrote Fläche gleitet zum gewählten Feld.
 */
export function ChoiceGroup<T extends string>({
  legend,
  hint,
  options,
  value,
  onChange,
  error,
  field,
  disabled = false,
  legendHidden = false,
}: {
  legend: string;
  /** Die Beschriftung steht schon als Überschrift darüber; hier nur für Bedienungshilfen. */
  legendHidden?: boolean;
  hint?: ReactNode;
  options: readonly { value: T; label: string }[];
  value: T | "";
  onChange: (value: T) => void;
  error?: string | null;
  field?: string;
  disabled?: boolean;
}) {
  const id = useId();
  const chosen = options.findIndex((option) => option.value === value);
  return (
    <fieldset
      role="radiogroup"
      aria-invalid={error ? true : undefined}
      data-field={field}
      aria-describedby={[hint ? `${id}-hint` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined}
      disabled={disabled}
      className="min-w-0"
    >
      <legend className={legendHidden ? "sr-only" : "font-medium"}>{legend}</legend>
      {hint ? (
        <p id={`${id}-hint`} className="text-ink-muted">
          {hint}
        </p>
      ) : null}
      <div
        className={`relative grid gap-1 rounded-[1.75rem] border border-line-strong bg-raised p-1 ${legendHidden && !hint ? "" : "mt-2"}`}
        style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
      >
        {chosen >= 0 ? (
          <span
            aria-hidden
            className="wine-fill absolute inset-y-1 left-1 rounded-3xl motion-safe:transition-transform motion-safe:duration-450 motion-safe:ease-spring"
            style={{
              width: `calc((100% - 0.5rem - ${options.length - 1} * 0.25rem) / ${options.length})`,
              transform: `translateX(calc(${chosen} * (100% + 0.25rem)))`,
            }}
          />
        ) : null}
        {options.map((option) => (
          <label
            key={option.value}
            className="press flex min-h-12 cursor-pointer items-center justify-center rounded-3xl px-2 py-2 text-center text-lg font-medium text-ink select-none [--press-color-time:0.3s] has-checked:text-white has-checked:[--press-light:rgb(255_255_255/0.4)] has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
          >
            <input
              type="radio"
              name={id}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
      <FieldError id={`${id}-error`} message={error} />
    </fieldset>
  );
}

/** Umschalter über einer Liste («Noch kaufen» / «Gekauft»): zwei runde Knöpfe, einer gilt. */
export function ChipChoice<T extends string>({
  legend,
  options,
  value,
  onChange,
}: {
  /** Nur für Bedienungshilfen */
  legend: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <div role="radiogroup" aria-label={legend} className="flex flex-wrap gap-2">
      {options.map((option) => (
        <label
          key={option.value}
          className={`${CHIP} ${CHIP_OFF} flex cursor-pointer items-center has-checked:bg-action has-checked:text-white has-checked:[--press-light:rgb(255_255_255/0.4)] has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink`}
        >
          <input
            type="radio"
            name={id}
            value={option.value}
            checked={option.value === value}
            onChange={() => onChange(option.value)}
            className="sr-only"
          />
          {option.label}
        </label>
      ))}
    </div>
  );
}
