/**
 * A espera dos relatórios, no sítio certo.
 *
 * Os relatórios leem todas as despesas antes de desenharem: sem fronteira AQUI,
 * trocar de relatório parecia um clique perdido (ver o `patrimonio/loading.tsx`,
 * que é o modelo disto). A forma é a que as quatro páginas têm em comum:
 * título, conclusão, escolhas e duas colunas.
 */
export default function Loading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-live="polite">
      <span className="sr-only">A carregar a análise…</span>

      <div>
        <div className="h-8 w-44 rounded bg-panel2" />
        <div className="mt-4 h-6 w-full max-w-xl rounded bg-panel2/70" />
        <div className="mt-2.5 h-6 w-2/3 max-w-sm rounded bg-panel2/70" />
      </div>

      <div className="flex gap-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-9 w-24 shrink-0 rounded-full bg-panel2/60" />
        ))}
      </div>

      <div className="duas-colunas">
        <div className="card space-y-5 p-5 sm:p-6">
          <div className="h-3.5 w-36 rounded bg-panel2" />
          <div className="h-9 w-48 rounded bg-panel2" />
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i}>
              <div className="mb-2 flex items-center justify-between gap-3">
                <div className="h-3.5 w-28 rounded bg-panel2" />
                <div className="h-3.5 w-16 rounded bg-panel2/60" />
              </div>
              <div className="h-2 w-full rounded-full bg-panel2/60" />
            </div>
          ))}
        </div>
        <div className="card p-5 sm:p-6">
          <div className="h-3.5 w-24 rounded bg-panel2" />
          <div className="mt-2 h-7 w-32 rounded bg-panel2" />
          <div className="mt-5 h-40 w-full rounded bg-panel2/40" />
        </div>
      </div>
    </div>
  );
}
