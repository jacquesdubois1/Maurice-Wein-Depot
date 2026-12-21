// Zugangsdaten für Supabase. Beide Werte sind öffentlich (siehe .env.example);
// geschützt sind die Daten durch Row Level Security, nicht durch diese Werte.

export class SupabaseConfigError extends Error {
  constructor(name: string) {
    super(
      `Die Umgebungsvariable ${name} fehlt. Trage sie in .env.local ein (Vorlage: .env.example) und starte die App neu.`,
    );
    this.name = "SupabaseConfigError";
  }
}

export function getSupabaseEnv(): { url: string; publishableKey: string } {
  // Die Namen müssen hier ausgeschrieben stehen, damit Next.js sie einsetzen kann.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url) throw new SupabaseConfigError("NEXT_PUBLIC_SUPABASE_URL");
  if (!publishableKey) {
    throw new SupabaseConfigError("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  }
  return { url, publishableKey };
}
