/** Zwischentitel in Keller und Merkliste: «Rotwein · 12». */
export function CategoryTitle({ title, count }: { title: string; count: number }) {
  return (
    <h2 className="text-xl font-bold">
      {title} <span className="text-ink-muted tabular-nums">· {count}</span>
    </h2>
  );
}
