import { GlassRules } from "@/components/settings/glass-rules";
import { LocationsEditor } from "@/components/settings/locations-editor";
import { getGlassRuleRows, getLocationRows } from "@/lib/settings";

// Die Teile der Einstellungen, die Daten des Kontos lesen. Jeder gehört hinter <Suspense>.

export async function Locations() {
  return <LocationsEditor locations={await getLocationRows()} />;
}

export async function Rules() {
  return <GlassRules rules={await getGlassRuleRows()} />;
}
