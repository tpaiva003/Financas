/** A forma da importação: título, os três passos e a zona do ficheiro. */
export default function ACarregar() {
  return (
    <div className="max-w-3xl space-y-6" aria-busy="true" aria-live="polite">
      <span className="sr-only">A carregar…</span>
      <div className="h-8 w-56 animate-pulse rounded-lg bg-panel2" />
      <div className="grid grid-cols-3 gap-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-7 animate-pulse rounded-lg bg-panel2" />
        ))}
      </div>
      <div className="h-80 animate-pulse rounded-2xl bg-panel2" />
    </div>
  );
}
