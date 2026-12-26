"use client";

import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";

import { deleteGlassRule, type SettingsResult } from "@/app/(app)/einstellungen/actions";
import { Confirm } from "@/components/ui/confirm";
import { Notice } from "@/components/ui/notice";
import { GLASS_SHORT_NAMES, listedInstead, ruleCounts } from "@/lib/glasses";
import { LOCATION_MESSAGES } from "@/lib/location-names";
import type { GlassRuleRow } from "@/lib/settings";

const KINDS = { rot: "Rotwein", weiss: "Weisswein", rose: "Roséwein" } as const;

/** Für welche Weine eine Regel gilt, z. B. «Weisswein» oder «Rotwein, Schaumwein». */
function scope(rule: GlassRuleRow): string {
  return [KINDS[rule.color], rule.sparkling ? "Schaumwein" : null, rule.sweet ? "Süsswein" : null].filter(Boolean).join(", ");
}

/**
 * Eigene Glas-Regeln ansehen und löschen (SPEC §8). Dazu die Antworten, die sich die App
 * von der KI gemerkt hat. Beide zählen nur, wo Riedels Liste schweigt; steht eine Sorte
 * darauf, sagt es die Regel dazu.
 */
export function GlassRules({ rules }: { rules: GlassRuleRow[] }) {
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function remove(id: string) {
    if (!navigator.onLine) {
      setError(LOCATION_MESSAGES.unreachable);
      return;
    }
    setError(null);
    setPendingId(id);
    startTransition(async () => {
      let result: SettingsResult;
      try {
        result = await deleteGlassRule(id);
      } catch (thrown) {
        unstable_rethrow(thrown);
        result = { ok: false, message: LOCATION_MESSAGES.unreachable };
      }
      startTransition(() => {
        setPendingId(null);
        if (!result.ok) setError(result.message);
      });
    });
  }

  if (rules.length === 0) {
    return (
      <p className="py-2">
        Noch keine. Es gilt Riedels Liste. Eine Regel entsteht für Weine, die dort nicht stehen: wenn die KI das ähnlichste Glas
        sucht oder du selbst eines für alle Weine dieser Art merken lässt.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <p>Zuerst gilt Riedels Liste. Die Regeln hier zählen nur für Weine, die dort nicht stehen.</p>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <ul className="divide-y divide-line">
        {rules.map((rule) => {
          const listed = listedInstead(rule);
          const idle = listed !== null || !ruleCounts(rule);
          return (
            <li key={rule.id} className="space-y-3 py-4 first:pt-1 last:pb-0">
              <div>
                <p className="text-lg font-medium wrap-anywhere">{rule.label}</p>
                <p>
                  {scope(rule)} → {GLASS_SHORT_NAMES[rule.glass]}
                </p>
                <p className="text-ink-muted">{rule.source === "ki" ? "Von der KI gemerkt" : "Deine Wahl"}</p>
                {idle ? (
                  <p className="mt-1">
                    Zählt nicht mehr. {listed ? `Laut Riedel: ${GLASS_SHORT_NAMES[listed.glass]}` : "Das Glas wird für jeden Wein neu gesucht"}
                  </p>
                ) : null}
              </div>
              <Confirm
                label="Regel löschen"
                variant="secondary"
                question={
                  idle
                    ? `Die Regel für «${rule.label}» löschen? Deine gespeicherten Weine behalten ihr Glas.`
                    : `Die Regel für «${rule.label}» löschen? Die betroffenen Weine bekommen wieder die übliche Empfehlung.`
                }
                confirmLabel="Ja, löschen"
                pending={pending && pendingId === rule.id}
                disabled={pending}
                pendingLabel="Wird gelöscht …"
                onConfirm={() => remove(rule.id)}
              />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
