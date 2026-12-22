"use client";

import { unstable_rethrow } from "next/navigation";
import { useId, useLayoutEffect, useState, useTransition, type FormEvent } from "react";

import { addLocation, deleteLocation, renameLocation, type SettingsResult } from "@/app/(app)/einstellungen/actions";
import { PlusIcon, SpinnerIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Confirm } from "@/components/ui/confirm";
import { TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { LOCATION_MESSAGES, MAX_LOCATION_NAME, bottleWord, cleanLocationName, deleteBlocker, locationNameError } from "@/lib/location-names";
import type { LocationRow } from "@/lib/settings";

/** Was gerade offen ist: nichts, ein Lagerort zum Ändern oder das Feld für einen neuen. */
type Open = null | { kind: "edit"; id: string } | { kind: "add" };

/**
 * Lagerorte anlegen, umbenennen und löschen (SPEC §5). Es ist immer nur eine Sache offen.
 * Löschen geht nur ohne Bestand; warum es nicht geht, steht in Worten da.
 */
export function LocationsEditor({ locations }: { locations: LocationRow[] }) {
  const [open, setOpen] = useState<Open>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const formId = useId();

  // Wer die Seite verlässt und zurückkommt, findet nichts Halbfertiges vor.
  useLayoutEffect(
    () => () => {
      setOpen(null);
      setError(null);
      setNotice(null);
    },
    [],
  );

  function show(next: Open, value = "") {
    setOpen(next);
    setName(value);
    setError(null);
    setNotice(null);
  }

  function run(action: () => Promise<SettingsResult>, onFailure: (message: string) => void) {
    if (!navigator.onLine) {
      onFailure(LOCATION_MESSAGES.unreachable);
      return;
    }
    startTransition(async () => {
      let result: SettingsResult;
      try {
        result = await action();
      } catch (thrown) {
        unstable_rethrow(thrown);
        result = { ok: false, message: LOCATION_MESSAGES.unreachable };
      }
      startTransition(() => {
        if (result.ok) show(null);
        else onFailure(result.message);
      });
    });
  }

  function save(event: FormEvent) {
    event.preventDefault();
    if (!open || pending) return;
    const cleaned = cleanLocationName(name);
    const others = locations.filter((location) => open.kind !== "edit" || location.id !== open.id).map((location) => location.name);
    const problem = locationNameError(cleaned, others);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    run(() => (open.kind === "edit" ? renameLocation(open.id, cleaned) : addLocation(cleaned)), setError);
  }

  return (
    <div className="space-y-4">
      {notice ? <Notice tone="error">{notice}</Notice> : null}

      <ul className="divide-y divide-line">
        {locations.map((location) => {
          const editing = open?.kind === "edit" && open.id === location.id;
          const blocker = deleteBlocker(location, locations.length);
          return (
            <li key={location.id} className="py-3 first:pt-1">
              {/* Die Schlüssel halten Zeile und Formular auseinander: Sonst würde React den Knopf
                  «Ändern» noch während des Tippens zum Knopf «Namen speichern» umbauen, und der
                  eine Tipp würde gleich speichern. */}
              {editing ? (
                <div key="edit" className="space-y-4">
                  <form id={formId} onSubmit={save}>
                    <TextField
                      label="Name des Lagerorts"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      error={error}
                      maxLength={MAX_LOCATION_NAME}
                      autoComplete="off"
                      enterKeyHint="done"
                      disabled={pending}
                    />
                  </form>
                  <Button type="submit" form={formId} className="w-full" disabled={pending}>
                    {pending ? (
                      <>
                        <SpinnerIcon className="size-6" />
                        Wird gespeichert …
                      </>
                    ) : (
                      "Namen speichern"
                    )}
                  </Button>
                  <Button variant="secondary" className="w-full" disabled={pending} onClick={() => show(null)}>
                    Abbrechen
                  </Button>
                  {blocker ? (
                    <p className="text-ink-muted">{blocker}</p>
                  ) : (
                    <Confirm
                      label="Lagerort löschen"
                      question={`«${location.name}» löschen? Das lässt sich nicht rückgängig machen.`}
                      confirmLabel="Ja, löschen"
                      pending={pending}
                      pendingLabel="Wird gelöscht …"
                      onConfirm={() => run(() => deleteLocation(location.id), setNotice)}
                    />
                  )}
                </div>
              ) : (
                <div key="row" className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-lg wrap-anywhere">{location.name}</p>
                    <p className="text-ink-muted tabular-nums">{bottleWord(location.bottles)}</p>
                  </div>
                  <Button
                    variant="secondary"
                    className="shrink-0"
                    disabled={pending}
                    aria-label={`${location.name} ändern`}
                    onClick={() => show({ kind: "edit", id: location.id }, location.name)}
                  >
                    Ändern
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {open?.kind === "add" ? (
        <div key="add" className="space-y-4">
          <form id={formId} onSubmit={save}>
            <TextField
              label="Neuer Lagerort"
              hint="Zum Beispiel der Ort oder der Raum"
              value={name}
              onChange={(event) => setName(event.target.value)}
              error={error}
              maxLength={MAX_LOCATION_NAME}
              autoComplete="off"
              enterKeyHint="done"
              disabled={pending}
            />
          </form>
          <Button type="submit" form={formId} className="w-full" disabled={pending}>
            {pending ? (
              <>
                <SpinnerIcon className="size-6" />
                Wird angelegt …
              </>
            ) : (
              "Lagerort anlegen"
            )}
          </Button>
          <Button variant="secondary" className="w-full" disabled={pending} onClick={() => show(null)}>
            Abbrechen
          </Button>
        </div>
      ) : (
        <Button key="open" variant="secondary" className="w-full" disabled={pending} onClick={() => show({ kind: "add" })}>
          <PlusIcon className="size-6" />
          Lagerort hinzufügen
        </Button>
      )}
    </div>
  );
}
