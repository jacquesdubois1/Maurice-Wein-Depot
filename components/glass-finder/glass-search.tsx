"use client";

import { unstable_rethrow } from "next/navigation";
import { useMemo, useState, useTransition, type FormEvent } from "react";

import { findSimilarGlass, type SimilarGlassResult } from "@/app/(app)/glas-finder/actions";
import { SpinnerIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { ChoiceGroup } from "@/components/ui/choice";
import { TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { GlassName } from "@/components/wine/glass-name";

import { GlassAnswer } from "./glass-answer";
import { MIN_QUERY, cleanQuery, findGlasses, hitLine, type FinderHit } from "@/lib/glass-finder";
import { namesChampagne, namesSparkling, normalizeTerm, standardGlass, type GlassKey, type GlassRule, type WineColor } from "@/lib/glasses";
import type { AiFailure } from "@/lib/scan";

export const COLORS: readonly { value: WineColor; label: string }[] = [
  { value: "rot", label: "Rot" },
  { value: "weiss", label: "Weiss" },
  { value: "rose", label: "Rosé" },
];

/** Warum die KI nicht gefragt werden konnte – in normaler Sprache. */
export const FAILURES: Record<AiFailure, string> = {
  limit: "Für heute sind die KI-Abfragen aufgebraucht. Morgen geht es wieder. Bis dahin gilt die Standard-Empfehlung.",
  timeout: "Das hat zu lange gedauert. Bis es wieder klappt, gilt die Standard-Empfehlung.",
  unreachable: "Die Verbindung fehlt. Bis sie wieder da ist, gilt die Standard-Empfehlung.",
  failed: "Die Suche hat gerade nicht geklappt. Bis es wieder klappt, gilt die Standard-Empfehlung.",
  config: "Die KI-Einschätzung ist noch nicht eingerichtet. Es gilt die Standard-Empfehlung.",
  photo: "Die Suche hat gerade nicht geklappt. Bis es wieder klappt, gilt die Standard-Empfehlung.",
};

/** Eine Antwort gehört zum Suchtext und zur Farbe, für die sie geholt wurde. */
type Asked = { key: string; color: WineColor; result: SimilarGlassResult };

/**
 * Der zweite Weg im Glas-Finder (SPEC §8): Wein eintippen – Rebsorte, Region oder Name – und sehen, welches
 * der sechs Gläser passt. Gesucht wird beim Tippen im Browser, mit derselben Logik wie
 * beim Erfassen. Erst wenn Riedels Liste nichts hergibt, lässt sich die KI fragen.
 */
export function GlassSearch({ rules }: { rules: GlassRule[] }) {
  const [text, setText] = useState("");
  const [color, setColor] = useState<WineColor | "">("");
  const [colorMissing, setColorMissing] = useState(false);
  const [asked, setAsked] = useState<Asked | null>(null);
  const [pending, startTransition] = useTransition();

  const query = cleanQuery(text);
  const key = normalizeTerm(query);
  const searching = key.length >= MIN_QUERY;
  const hits = useMemo(() => (searching ? findGlasses(query, rules) : []), [searching, query, rules]);
  const champagne = namesChampagne(query);
  /** Steht der Wein auf Riedels Liste oder in einer eigenen Regel, braucht es die KI nicht. */
  const settled = hits.some((hit) => hit.source !== "ki");
  const answer = asked && asked.key === key && asked.color === color ? asked.result : null;
  /** Für diese Farbe ist die Antwort schon gemerkt. */
  const remembered = hits.some((hit) => hit.source === "ki" && hit.color === color);

  function closeKeyboard(event: FormEvent) {
    event.preventDefault();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }

  function ask() {
    if (color === "") {
      setColorMissing(true);
      return;
    }
    if (!navigator.onLine) {
      setAsked({ key, color, result: { ok: false, reason: "unreachable", glass: offlineGlass(color, query) } });
      return;
    }
    startTransition(async () => {
      let result: SimilarGlassResult;
      try {
        result = await findSimilarGlass({ query, color });
      } catch (thrown) {
        unstable_rethrow(thrown);
        result = { ok: false, reason: "unreachable", glass: offlineGlass(color, query) };
      }
      startTransition(() => setAsked({ key, color, result }));
    });
  }

  return (
    <div className="space-y-5">
      <form role="search" onSubmit={closeKeyboard}>
        <TextField
          label="Welcher Wein?"
          hint="Rebsorte, Region oder Name – zum Beispiel Barolo, Chasselas oder Rioja"
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          value={text}
          onChange={(event) => setText(event.target.value)}
          className="[&::-webkit-search-cancel-button]:hidden"
        />
      </form>

      <div aria-live="polite" className="space-y-5 empty:hidden">
        {searching && hits.length === 1 ? (
          <GlassAnswer glass={hits[0].glass} color={hits[0].color} line={hitLine(hits[0])} reason={hits[0].reason} />
        ) : searching && hits.length > 1 ? (
          <Card>
            <CardTitle>Es kommt auf den Wein an</CardTitle>
            <ul className="divide-y divide-line">
              {hits.map((hit) => (
                <li key={`${hit.source}-${hit.glass}-${hit.match}-${hit.color}`} className="py-3 first:pt-1 last:pb-0">
                  <Hit hit={hit} />
                </li>
              ))}
            </ul>
          </Card>
        ) : null}

        {searching && !settled ? (
          <Card>
            <CardTitle>{hits.length > 0 ? "Andere Farbe" : champagne ? "Es kommt auf die Farbe an" : "Nicht auf Riedels Liste"}</CardTitle>
            <p>
              {hits.length > 0
                ? "Für eine andere Farbe kannst du das ähnlichste Glas suchen lassen."
                : champagne
                  ? "Riedel nennt nur ein Glas für Rosé Champagne. Für weissen kann die KI das ähnlichste Glas suchen."
                  : `«${query}» steht nicht auf Riedels Liste. Die KI kann das ähnlichste Glas suchen.`}
            </p>
            <div className="mt-4 space-y-4">
              <ChoiceGroup
                legend="Farbe des Weins"
                options={COLORS}
                value={color}
                onChange={(value) => {
                  setColor(value);
                  setColorMissing(false);
                }}
                disabled={pending}
                error={colorMissing ? "Bitte wähle zuerst die Farbe." : null}
              />
              {/* Eine gemerkte Antwort steht schon oben bei den Treffern. */}
              {answer && !remembered ? (
                answer.ok ? (
                  <div className="rounded-xl border border-line bg-raised px-4 py-3">
                    <Hit hit={answer.hit} plain />
                  </div>
                ) : (
                  <>
                    <Notice>{FAILURES[answer.reason]}</Notice>
                    <div className="rounded-xl border border-line bg-raised px-4 py-3">
                      <GlassLine glass={answer.glass} />
                      <p className="mt-1 text-ink-muted">Standard-Empfehlung</p>
                    </div>
                  </>
                )
              ) : null}
              {remembered || answer?.ok ? null : (
                <Button className="w-full" disabled={pending} onClick={ask}>
                  {pending ? (
                    <>
                      <SpinnerIcon className="size-6" />
                      Glas wird gesucht …
                    </>
                  ) : answer ? (
                    "Nochmals versuchen"
                  ) : (
                    "Ähnlichstes Glas suchen"
                  )}
                </Button>
              )}
            </div>
          </Card>
        ) : null}
      </div>
    </div>
  );
}

/** Ohne Verbindung gilt derselbe Standard wie auf dem Server (SPEC §7). */
const offlineGlass = (color: WineColor, query: string): GlassKey => standardGlass({ color, sparkling: namesSparkling(query) });

function GlassLine({ glass }: { glass: GlassKey }) {
  return (
    <p className="text-xl font-medium">
      <GlassName glass={glass} />
    </p>
  );
}

/** Ein Treffer: das Glas, darunter ehrlich, woher die Empfehlung kommt (SPEC §7). */
function Hit({ hit, plain = false }: { hit: FinderHit; plain?: boolean }) {
  return (
    <>
      <p className="text-xl font-medium">
        <GlassName glass={hit.glass} />
      </p>
      <p className="mt-1 text-ink-muted">{plain ? hitLine({ ...hit, color: null }) : hitLine(hit)}</p>
      {hit.reason ? <p className="mt-1">{hit.reason}</p> : null}
    </>
  );
}
