/**
 * A espera da lista de ativos, e entre ela e a ficha de um ativo.
 *
 * O `patrimonio/loading.tsx` responde ao entrar na secção; ao descer da lista
 * para `/patrimonio/ativos/[id]` — a página com mais leituras da app — era
 * preciso uma fronteira AQUI, senão o toque num investimento não fazia nada
 * durante segundos. Ver o modelo em `patrimonio/loading.tsx`.
 */
export default function Loading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-live="polite">
      <span className="sr-only">A carregar…</span>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="h-8 w-44 rounded bg-panel2" />
          <div className="mt-2 h-4 w-56 max-w-full rounded bg-panel2/60" />
        </div>
        <div className="h-10 w-40 rounded-full bg-panel2/60" />
      </div>

      <div className="card divide-y divide-hair2">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex items-center justify-between gap-3 px-5 py-5">
            <div className="h-4 w-40 max-w-full rounded bg-panel2" />
            <div className="h-4 w-20 shrink-0 rounded bg-panel2/60" />
          </div>
        ))}
      </div>
    </div>
  );
}
