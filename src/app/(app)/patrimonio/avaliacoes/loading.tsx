/** O cabeçalho e as quatro fases: a forma do que aí vem. */
export default function Loading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-live="polite">
      <span className="sr-only">A carregar o funil…</span>
      <div>
        <div className="h-8 w-28 rounded bg-panel2" />
        <div className="mt-2 h-4 w-80 max-w-full rounded bg-panel2/60" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i}>
            <div className="h-4 w-24 rounded bg-panel2" />
            <div className="card mt-3 h-36 p-4">
              <div className="h-4 w-32 rounded bg-panel2" />
              <div className="mt-4 h-6 w-24 rounded bg-panel2/60" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
