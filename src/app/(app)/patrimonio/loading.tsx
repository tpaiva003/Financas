/**
 * O que se vê enquanto uma página do património se prepara.
 *
 * **Porque é que isto faltava e custou caro.** As páginas do património leem
 * bens, movimentos, desdobramentos, anexos e cotações antes de desenharem seja o
 * que for. Sem uma fronteira de espera **dentro** desta secção, o Next segura a
 * navegação até o servidor responder: carrega-se em "Ativos" e **não acontece
 * nada** — o menu não muda, a página não muda, e a leitura óbvia é que o clique
 * se perdeu. Então carrega-se outra vez, e a segunda vez também não faz nada.
 *
 * Havia um `loading.tsx` no `(app)`, mas está acima de todas estas rotas: ao
 * trocar entre irmãs (`/patrimonio` → `/patrimonio/ativos`) não era ele que
 * respondia. Este está no sítio certo — ao pé das rotas que demoram.
 *
 * **Tem a forma do que vai aparecer**, e não um símbolo a girar: o título, as
 * pastilhas e o cartão do número com o gráfico ao lado. Assim a página não salta quando
 * os dados chegam, e quem está a olhar percebe que já está no ecrã certo.
 */
export default function Loading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-live="polite">
      <span className="sr-only">A carregar o património…</span>

      <div>
        <div className="h-8 w-44 rounded bg-panel2" />
        <div className="mt-2 h-4 w-64 max-w-full rounded bg-panel2/60" />
      </div>

      <div className="flex gap-2 overflow-hidden">
        {["w-16", "w-28", "w-24", "w-20"].map((w) => (
          <div key={w} className={`h-10 shrink-0 rounded-full bg-panel2/60 ${w}`} />
        ))}
      </div>

      <div className="card grid gap-x-10 gap-y-6 p-5 sm:p-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div>
          <div className="h-3 w-32 rounded bg-panel2" />
          <div className="mt-3 h-10 w-56 max-w-full rounded bg-panel2" />
          <div className="mt-3 h-4 w-60 max-w-full rounded bg-panel2/60" />
        </div>
        <div className="h-72 rounded-inner bg-panel2/50" />
      </div>

      <div className="card space-y-4 p-5 sm:p-6">
        {[0, 1, 2].map((i) => (
          <div key={i}>
            <div className="mb-2 flex items-center justify-between gap-3">
              <div className="h-4 w-24 rounded bg-panel2" />
              <div className="h-4 w-20 rounded bg-panel2/60" />
            </div>
            <div className="h-2 w-full rounded-full bg-panel2/50" />
          </div>
        ))}
      </div>
    </div>
  );
}
