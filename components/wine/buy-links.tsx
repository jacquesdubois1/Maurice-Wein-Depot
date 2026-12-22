import { ExternalIcon } from "@/components/icons";
import type { BuyLink } from "@/lib/buy-links";

/**
 * Kauf-Links (SPEC §8): Such-Links, die im Browser bzw. in der Vivino-App aufgehen. Die
 * App selbst ruft dort nichts ab. Jede Zeile ist ein ganzer Link mit Wort und Symbol.
 */
export function BuyLinks({ links }: { links: BuyLink[] }) {
  return (
    // -mb-2: Die letzte Zeile bringt ihren Abstand selbst mit.
    <ul className="-mb-2 divide-y divide-line">
      {links.map((link) => (
        <li key={link.id}>
          <a
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            className="-mx-2 flex min-h-14 items-center gap-3 rounded-xl px-2 py-2 transition-colors active:bg-raised"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-lg font-medium wrap-anywhere">{link.label}</span>
              <span className="block text-ink-muted">{link.hint}</span>
            </span>
            <ExternalIcon className="size-6 shrink-0 text-ink-muted" />
          </a>
        </li>
      ))}
    </ul>
  );
}
