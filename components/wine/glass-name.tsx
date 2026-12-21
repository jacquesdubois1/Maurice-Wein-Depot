import { GLASS_NAMES, GLASS_SHORT_NAMES, type GlassKey } from "@/lib/glasses";

/**
 * Voller Name eines Glases, z. B. «RIEDEL Performance Syrah / Shiraz». Der Teil nach der
 * Serie bleibt auf einer Zeile: Umgebrochen wird vor «Syrah», nie vor dem Schrägstrich.
 */
export function GlassName({ glass }: { glass: GlassKey }) {
  const full = GLASS_NAMES[glass];
  const short = GLASS_SHORT_NAMES[glass];
  if (!full.endsWith(short)) return full;
  return (
    <>
      {full.slice(0, -short.length)}
      <span className="whitespace-nowrap">{short}</span>
    </>
  );
}
