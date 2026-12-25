"use client";

import { ErrorView } from "@/components/error-view";

// Fehler auf einer Seite nach dem Login: Kopfzeile und Tab-Leiste bleiben stehen.
export default function AppErrorPage(props: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <div className="px-safe-4">
      <ErrorView {...props} />
    </div>
  );
}
