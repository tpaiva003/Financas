import { ComoSeCalcula } from "@/components/ui/ComoSeCalcula";
import { formatCents, type AnalisePatrimonio } from "@/lib/domain";
import { conclusaoDoCrescimento, mesPorExtenso } from "@/lib/domain/frase-relatorio";
import { quantos } from "@/lib/texto";
import { Frase } from "./Frase";

const cor = (cents: number) => (cents > 0 ? "text-credit" : cents < 0 ? "text-debt" : "text-fg");

/** Um montante com sinal, na cor de ganho ou perda. */
function Variacao({ cents }: { cents: number }) {
  return (
    <span className={`font-mono tnum ${cor(cents)}`}>
      {cents > 0 ? "+" : ""}
      <span className="dinheiro">{formatCents(cents)}</span>
    </span>
  );
}

/** Como o património cresceu, e quanto disso foi dinheiro posto de lado. */
export function CrescimentoDoPatrimonio({ analise }: { analise: AnalisePatrimonio }) {
  const frase = conclusaoDoCrescimento(analise);
  const { melhorMes, piorMes, mesComMaisCompras: maisCompras } = analise;

  return (
    <section className="space-y-4 pt-2">
      <div>
        <h2 className="font-display text-lg font-semibold tracking-tight">Como o património cresceu</h2>
        {frase ? (
          <div className="mt-1">
            <Frase pedacos={frase} />
          </div>
        ) : (
          <>
            <p className="mt-1 max-w-[60ch] text-sm text-fg-muted">
              Ainda não há dois meses medidos para comparar. A app guarda uma fotografia do património
              por dia, e isto preenche-se sozinho.
            </p>
            <ComoSeCalcula titulo="Porque não contam os meses para trás" className="mt-1">
              <p>
                Os meses reconstruídos trazem o saldo de hoje das contas projetado para trás. A
                diferença entre duas estimativas não é um facto.
              </p>
            </ComoSeCalcula>
          </>
        )}
      </div>

      {frase ? (
        <div className="duas-colunas">
          <section className="card p-5 sm:p-6">
            <h3 className="eyebrow">Mês a mês</h3>
            <ul className="mt-2 divide-y divide-hair2">
              {[...analise.meses].reverse().map((m) => (
                <li key={m.mes} className="flex items-start justify-between gap-4 py-3 text-sm last:pb-0">
                  <span className="min-w-0">
                    <span className="block text-fg first-letter:uppercase">{mesPorExtenso(m.mes)}</span>
                    <span className="mt-0.5 block text-xs text-fg-muted">
                      <span className="dinheiro tnum">{formatCents(m.netCents)}</span>
                      {m.compras > 0 ? ` · ${quantos(m.compras, "compra")}` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    {m.variacaoCents === null ? (
                      <span className="text-xs text-fg-muted">reconstruído</span>
                    ) : (
                      <>
                        <Variacao cents={m.variacaoCents} />
                        {m.reforcoCents !== 0 ? (
                          <span className="mt-0.5 block text-xs text-fg-muted">
                            <span className="dinheiro tnum">{formatCents(m.reforcoCents)}</span> de reforço
                          </span>
                        ) : null}
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="card p-5 sm:p-6">
            {/* A pergunta que o gráfico não responde: quanto do crescimento é
                dinheiro que se pôs, e quanto é o que lá estava a valorizar. */}
            <h3 className="eyebrow">De onde veio</h3>
            <dl className="mt-3 space-y-3 text-sm">
              <Linha nome="Dinheiro que puseste">
                <span className="font-mono tnum text-fg">
                  <span className="dinheiro">{formatCents(analise.totalReforcosCents)}</span>
                </span>
              </Linha>
              {analise.totalSemReforcosCents !== null ? (
                <Linha nome="O que não veio de reforços">
                  <Variacao cents={analise.totalSemReforcosCents} />
                </Linha>
              ) : null}
            </dl>
            <ComoSeCalcula className="mt-1">
              <p>
                O que entrou é dinheiro teu. O resto é o que o património fez sozinho, e inclui tudo:
                uma casa a valorizar e um crédito a amortizar entram na mesma conta. É um saldo, não
                uma rentabilidade.
              </p>
            </ComoSeCalcula>

            <dl className="mt-3 space-y-3 border-t border-hair2 pt-4 text-sm">
              {melhorMes ? (
                <Linha nome="Melhor mês" nota={mesPorExtenso(melhorMes.mes)}>
                  <Variacao cents={melhorMes.variacaoCents!} />
                </Linha>
              ) : null}
              {piorMes && piorMes.mes !== melhorMes?.mes ? (
                <Linha nome="Pior mês" nota={mesPorExtenso(piorMes.mes)}>
                  <Variacao cents={piorMes.variacaoCents!} />
                </Linha>
              ) : null}
              {maisCompras ? (
                <Linha nome="Mês com mais compras" nota={mesPorExtenso(maisCompras.mes)}>
                  <span className="text-fg">{quantos(maisCompras.compras, "compra")}</span>
                  <span className="mt-0.5 block text-xs text-fg-muted">
                    <span className="dinheiro tnum">{formatCents(maisCompras.reforcoCents)}</span>
                  </span>
                </Linha>
              ) : null}
            </dl>
          </section>
        </div>
      ) : null}
    </section>
  );
}

function Linha({ nome, nota, children }: { nome: string; nota?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="min-w-0 text-fg-muted">
        {nome}
        {nota ? <span className="mt-0.5 block text-xs">{nota}</span> : null}
      </dt>
      <dd className="shrink-0 text-right">{children}</dd>
    </div>
  );
}
