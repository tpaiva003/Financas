/** A forma das recorrentes: a soma por mês e a lista. Modelo em `patrimonio/loading.tsx`. */
export default function Loading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-live="polite">
      <span className="sr-only">A carregar as recorrentes…</span>
      <div className="h-8 w-48 rounded bg-panel2" />
      <div className="duas-colunas">
        <div className="card space-y-3 p-5 sm:p-6 xl:order-last">
          <div className="h-3 w-40 rounded bg-panel2/60" />
          <div className="h-9 w-44 max-w-full rounded bg-panel2" />
          <div className="h-4 w-56 max-w-full rounded bg-panel2/60" />
        </div>
        <div className="card divide-y divide-hair2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex items-start justify-between gap-3 px-5 py-4">
              <div className="min-w-0 flex-1">
                <div className="h-4 w-40 max-w-full rounded bg-panel2" />
                <div className="mt-2 h-3 w-52 max-w-full rounded bg-panel2/60" />
              </div>
              <div className="h-4 w-20 rounded bg-panel2/60" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
