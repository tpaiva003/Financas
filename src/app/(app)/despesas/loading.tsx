/**
 * A espera das despesas — a lista cresce com o histórico e a fronteira do
 * `(app)` não responde ao trocar entre irmãs (lista → nova → editar). Ver o
 * modelo em `patrimonio/loading.tsx`.
 */
export default function Loading() {
  return (
    <div className="space-y-3 lg:space-y-6" aria-busy="true" aria-live="polite">
      <span className="sr-only">A carregar as despesas…</span>

      <div>
        <div className="h-8 w-40 rounded bg-panel2" />
        <div className="mt-2 h-4 w-56 max-w-full rounded bg-panel2/60" />
      </div>

      <div className="duas-colunas">
        <div className="min-w-0">
          <div className="flex gap-2">
            <div className="h-11 flex-1 rounded-inner bg-panel2/60" />
            <div className="h-11 w-24 rounded-full bg-panel2/60 xl:hidden" />
          </div>
          <div className="mt-3 flex gap-1.5 overflow-hidden">
            {["w-20", "w-24", "w-24", "w-20"].map((w, i) => (
              <div key={i} className={`h-10 shrink-0 rounded-full bg-panel2/40 ${w}`} />
            ))}
          </div>

          <div className="mt-5 flex items-center justify-between border-b border-hair pb-2">
            <div className="h-6 w-36 rounded bg-panel2" />
            <div className="h-4 w-24 rounded bg-panel2/60" />
          </div>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="flex items-start gap-3 border-b border-hair2 py-3">
              <div className="h-10 w-10 shrink-0 rounded-xl bg-panel2/60" />
              <div className="min-w-0 flex-1">
                <div className="h-4 w-40 max-w-full rounded bg-panel2" />
                <div className="mt-2 h-3 w-28 rounded bg-panel2/60" />
              </div>
              <div className="h-4 w-16 rounded bg-panel2" />
            </div>
          ))}
        </div>

        <div className="hidden h-96 rounded-2xl bg-panel2/40 xl:block" />
      </div>
    </div>
  );
}
