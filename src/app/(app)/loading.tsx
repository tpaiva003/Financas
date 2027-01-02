/**
 * O que se vê enquanto uma página da app se desenha.
 *
 * Todas as páginas da app são renderizadas no servidor e vão à base de dados
 * antes de mostrar seja o que for. Sem isto, tocar num item do menu não dava
 * sinal nenhum durante esse tempo — no telemóvel, com rede fraca, parecia que o
 * toque não tinha sido registado e a pessoa carregava outra vez.
 *
 * É de propósito um esqueleto e não um "a carregar…": ocupa o sítio de onde o
 * conteúdo vai aparecer, por isso a página não salta quando ele chega. As
 * margens são as do layout; postas aqui outra vez, o título entrava deslocado.
 */
export default function ACarregar() {
  return (
    <div aria-busy="true" aria-live="polite">
      <span className="sr-only">A carregar…</span>
      <div aria-hidden className="animate-pulse">
        <div className="h-8 w-48 max-w-full rounded-lg bg-panel2" />
        <div className="duas-colunas mt-6">
          <div>
            <div className="h-40 rounded-2xl bg-panel2" />
            <div className="mt-6">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="flex items-center gap-4 border-b border-hair2 py-3.5">
                  <div className="h-10 w-10 shrink-0 rounded-xl bg-panel2" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="h-3.5 w-1/2 rounded bg-panel2" />
                    <div className="h-3 w-1/3 rounded bg-panel2" />
                  </div>
                  <div className="h-4 w-16 shrink-0 rounded bg-panel2" />
                </div>
              ))}
            </div>
          </div>
          <div className="hidden h-56 rounded-2xl bg-panel2 xl:block" />
        </div>
      </div>
    </div>
  );
}
