/** A forma do ambiente: as pessoas e, ao lado, as definições. */
export default function Loading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-live="polite">
      <span className="sr-only">A carregar o ambiente…</span>

      <div>
        <div className="h-8 w-44 rounded bg-panel2" />
        <div className="mt-2 h-4 w-40 rounded bg-panel2/60" />
      </div>

      <div className="duas-colunas">
        <div className="card divide-y divide-hair2 px-4 py-1 sm:px-5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-3 py-3">
              <div className="h-10 w-10 shrink-0 rounded-full bg-panel2" />
              <div className="min-w-0 flex-1">
                <div className="h-4 w-32 rounded bg-panel2" />
                <div className="mt-2 h-3 w-48 max-w-full rounded bg-panel2/60" />
              </div>
            </div>
          ))}
        </div>
        <div className="card divide-y divide-hair2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="px-4 py-3.5 sm:px-5">
              <div className="h-4 w-28 rounded bg-panel2" />
              <div className="mt-2 h-3 w-36 rounded bg-panel2/60" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
