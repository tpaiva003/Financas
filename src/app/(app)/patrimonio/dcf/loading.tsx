/** Campos de um lado, resultado do outro: a forma do que aí vem. */
export default function Loading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-live="polite">
      <span className="sr-only">A carregar a avaliação…</span>
      <div>
        <div className="h-8 w-40 rounded bg-panel2" />
        <div className="mt-2 h-4 w-80 max-w-full rounded bg-panel2/60" />
      </div>
      <div className="duas-colunas">
        <div className="card space-y-5 p-5">
          <div className="h-5 w-28 rounded bg-panel2" />
          {[0, 1, 2].map((i) => (
            <div key={i} className="grid gap-4 sm:grid-cols-2">
              {[0, 1].map((j) => (
                <div key={j}>
                  <div className="h-3 w-24 rounded bg-panel2" />
                  <div className="mt-2 h-10 rounded-inner bg-panel2/50" />
                </div>
              ))}
            </div>
          ))}
        </div>
        <div className="card h-64 p-5">
          <div className="h-3 w-32 rounded bg-panel2" />
          <div className="mt-3 h-9 w-40 rounded bg-panel2" />
          <div className="mt-5 h-20 rounded-inner bg-panel2/50" />
        </div>
      </div>
    </div>
  );
}
