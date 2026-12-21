import { useId } from "react";

import { MinusIcon, PlusIcon } from "@/components/icons";
import { FIELD_CLASS } from "@/components/ui/field";

const STEP_BUTTON_BASE =
  "inline-flex shrink-0 select-none items-center justify-center rounded-xl border border-line-strong bg-surface text-ink transition-[background-color,scale] active:bg-raised motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:border-line disabled:text-ink-muted/50";

/** Quadratischer Knopf für «−» und «+»: 56 px, gut mit dem Daumen zu treffen. */
export const STEP_BUTTON = `${STEP_BUTTON_BASE} size-14`;

/**
 * Derselbe Knopf für Zeilen, in denen daneben ein Wort steht: auf sehr schmalen
 * Bildschirmen (unter 360 px) 48 px, damit das Wort Platz hat.
 */
export const STEP_BUTTON_COMPACT = `${STEP_BUTTON_BASE} size-12 min-[360px]:size-14`;

/**
 * Anzahl mit «−» und «+» und einem Feld dazwischen, in das sich die Zahl auch tippen
 * lässt. Der Wert ist Text – was getippt wird, bleibt stehen und wird erst beim
 * Speichern geprüft.
 */
export function Stepper({
  label,
  value,
  onChange,
  min = 0,
  max = 9999,
  invalid = false,
  describedBy,
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  min?: number;
  max?: number;
  invalid?: boolean;
  describedBy?: string;
  disabled?: boolean;
}) {
  const id = useId();
  const number = /^\d+$/.test(value.trim()) ? Number(value.trim()) : null;

  function step(delta: number) {
    const next = Math.min(max, Math.max(min, (number ?? 0) + delta));
    onChange(String(next));
  }

  return (
    <div>
      <label htmlFor={id} className="block font-medium">
        {label}
      </label>
      <div className="mt-2 flex items-center gap-2">
        <button
          type="button"
          aria-label={`${label}: eine weniger`}
          className={STEP_BUTTON}
          disabled={disabled || (number !== null && number <= min)}
          onClick={() => step(-1)}
        >
          <MinusIcon className="size-6" />
        </button>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={4}
          autoComplete="off"
          enterKeyHint="done"
          value={value}
          disabled={disabled}
          aria-invalid={invalid ? true : undefined}
          aria-describedby={describedBy}
          onChange={(event) => onChange(event.target.value)}
          onFocus={(event) => event.target.select()}
          className={`${FIELD_CLASS} text-center tabular-nums`}
        />
        <button
          type="button"
          aria-label={`${label}: eine mehr`}
          className={STEP_BUTTON}
          disabled={disabled || (number !== null && number >= max)}
          onClick={() => step(1)}
        >
          <PlusIcon className="size-6" />
        </button>
      </div>
    </div>
  );
}
