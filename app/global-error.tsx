"use client";

// Letztes Netz: ersetzt das ganze Dokument, wenn sogar das Grundlayout scheitert.
// Ohne globale Stile und Schriften, darum mit festen Werten.
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="de-CH">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          gap: 16,
          padding: 20,
          fontFamily: "system-ui, sans-serif",
          fontSize: 18,
          lineHeight: "28px",
          color: "#1f1a17",
          background: "#faf7f2",
        }}
      >
        <title>Fehler · Maurice Wein-Depot</title>
        <h1
          style={{
            fontFamily: "ui-serif, Georgia, serif",
            fontSize: 32,
            lineHeight: "40px",
            fontWeight: 500,
            margin: 0,
          }}
        >
          Das hat nicht geklappt
        </h1>
        <p style={{ margin: 0, color: "#5b524c" }}>
          Die App konnte gerade nicht geladen werden. Meist hilft es, es
          nochmals zu versuchen.
        </p>
        <button
          type="button"
          onClick={() => retry()}
          style={{
            minHeight: 56,
            padding: "8px 20px",
            border: 0,
            borderRadius: 28,
            font: "inherit",
            fontSize: 20,
            fontWeight: 500,
            color: "#ffffff",
            background: "#e60008",
          }}
        >
          Nochmals versuchen
        </button>
      </body>
    </html>
  );
}
