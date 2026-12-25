"use client";

import { useState, type FormEvent } from "react";

import { SearchIcon, SpinnerIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { MAX_QUERY_LENGTH, MIN_QUERY_LENGTH } from "@/lib/scan";
import { useSettled } from "@/lib/use-settled";

import type { ScanNote } from "./use-label-scan";

// Erfassen ohne Foto (Wunsch vom 25.12.2026): den Wein eintippen, die KI füllt das Formular.

export function WineSearch({
  query,
  note,
  online,
  onQuery,
  onSearch,
  onManual,
  onBack,
}: {
  query: string;
  note: ScanNote | null;
  online: boolean;
  onQuery: (query: string) => void;
  onSearch: (query: string) => void;
  /** «Selbst ausfüllen»: weiter zum Formular */
  onManual: () => void;
  onBack: () => void;
}) {
  const [missing, setMissing] = useState(false);
  const settled = useSettled();

  function submit(event: FormEvent) {
    event.preventDefault();
    if (query.trim().length < MIN_QUERY_LENGTH) {
      setMissing(true);
      return;
    }
    onSearch(query.trim());
  }

  return (
    <div className="space-y-5">
      {!online ? (
        <Notice>
          Dein Handy hat gerade keine Verbindung. Ohne Netz kann die App keine Weine suchen. Du kannst die
          Angaben selbst ausfüllen.
        </Notice>
      ) : note ? (
        <Notice tone={note.tone}>{note.text}</Notice>
      ) : null}
      <form role="search" noValidate onSubmit={submit} className="space-y-5">
        <TextField
          label="Welcher Wein ist es?"
          hint="Name und wenn möglich Produzent und Jahrgang, zum Beispiel Tignanello Antinori 2019"
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          autoFocus
          maxLength={MAX_QUERY_LENGTH}
          value={query}
          onChange={(event) => {
            onQuery(event.target.value);
            setMissing(false);
          }}
          error={missing ? "Bitte tippe zuerst den Namen des Weins ein." : null}
          className="[&::-webkit-search-cancel-button]:hidden"
        />
        <Button type="submit" className="w-full">
          <SearchIcon className="size-6" />
          Wein suchen
        </Button>
      </form>
      <div className="space-y-3">
        <Button
          variant="secondary"
          className="w-full"
          onClick={(event) => {
            if (settled(event)) onManual();
          }}
        >
          Selbst ausfüllen
        </Button>
        <Button
          variant="secondary"
          className="w-full"
          onClick={(event) => {
            if (settled(event)) onBack();
          }}
        >
          Zurück zum Foto
        </Button>
      </div>
    </div>
  );
}

/** Die KI sucht. Der Knopf bricht ab und führt zurück zum Suchfeld. */
export function SearchProgress({ query, onCancel }: { query: string; onCancel: () => void }) {
  const settled = useSettled();
  return (
    <div className="space-y-5">
      <div role="status">
        <p className="flex gap-3 text-xl font-medium">
          <SpinnerIcon className="h-8 w-6 shrink-0" />
          <span className="min-w-0 break-words">«{query}» wird gesucht …</span>
        </p>
        <p className="mt-1 text-ink-muted">Das dauert meist ein paar Sekunden</p>
      </div>
      <Button
        variant="secondary"
        className="w-full"
        onClick={(event) => {
          if (settled(event)) onCancel();
        }}
      >
        Abbrechen
      </Button>
    </div>
  );
}
