/** A forma da consola: os quatro números e as secções fechadas. */
export default function Loading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-live="polite">
      <span className="sr-only">A carregar a plataforma…</span>

      <div>
        <div className="h-8 w-44 rounded bg-panel2" />
        <div className="mt-2 h-4 w-72 max-w-full rounded bg-panel2/60" />
      </div>

      <div className="card grid grid-cols-2 gap-x-4 gap-y-5 p-4 sm:p-5 md:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i}>
            <div className="h-3 w-20 rounded bg-panel2/60" />
            <div className="mt-2 h-6 w-12 rounded bg-panel2" />
          </div>
        ))}
      </div>

      <div className="card divide-y divide-hair2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="px-4 py-3.5 sm:px-5">
            <div className="h-4 w-36 rounded bg-panel2" />
            <div className="mt-2 h-3 w-24 rounded bg-panel2/60" />
          </div>
        ))}
      </div>
    </div>
  );
}
