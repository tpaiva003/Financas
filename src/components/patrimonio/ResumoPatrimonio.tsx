import { Suspense } from "react";
import Link from "next/link";
import {
  buildNetWorthSeries,
  focoDe,
  focoVazioPorExtenso,
  formatCents,
  snapshotsDoFoco,
} from "@/lib/domain";
import { FocoPatrimonio } from "@/components/FocoPatrimonio";
import { NetWorthChart } from "@/components/NetWorthChart";
import { Cabecalho } from "@/components/ui/Cabecalho";
import { ComoSeCalcula } from "@/components/ui/ComoSeCalcula";
import { Vazio } from "@/components/ui/Vazio";
import {
  captureNetWorthSnapshot,
  getNetWorthHistoryCompleto,
  linhasDeIndice,
} from "@/lib/services/networth-history-service";
import { quantos } from "@/lib/texto";
import type { DadosDoPatrimonio } from "./dados";

/** O resumo: quanto tens ao todo, como lá chegaste e onde está. */
export function ResumoPatrimonio({ d }: { d: DadosDoPatrimonio }) {
  const { foco, netFoco, net, ratesFoco } = d;
  const max = Math.max(...netFoco.byKind.map((k) => k.totalCents), 1);
  const temJuros = ratesFoco.annualInterestCents > 0 || ratesFoco.annualDebtInterestCents > 0;

  return (
    <>
      <Cabecalho titulo="Património" frase={focoDe(foco).pergunta} />
      <FocoPatrimonio atual={foco} />

      {net.assets.length === 0 ? (
        <Vazio
          icone="patrimonio"
          titulo="Ainda não há nada registado"
          acao={
            <Link href="/patrimonio/ativos" className="btn-primary">
              Ir para os ativos
            </Link>
          }
        >
          Regista as contas, os investimentos e a casa, e aqui aparece quanto tens ao todo.
        </Vazio>
      ) : (
        <section className="card grid gap-x-10 gap-y-6 p-5 sm:p-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <div>
            <p className="eyebrow">{foco === "tudo" ? "Património líquido" : focoDe(foco).label}</p>
            <p
              className={`mt-1 font-display text-4xl font-semibold tracking-tightest tnum sm:text-5xl xl:text-4xl ${
                netFoco.netCents < 0 ? "text-debt" : ""
              }`}
            >
              <span className="dinheiro">{formatCents(netFoco.netCents)}</span>
            </p>
            <p className="mt-2 text-sm text-fg-muted">
              {netFoco.assets.length === 0 ? (
                focoVazioPorExtenso(foco)
              ) : (
                <>
                  <span className="dinheiro">{formatCents(netFoco.totalAssetsCents)}</span> em bens
                  {netFoco.totalLiabilitiesCents > 0 ? (
                    <>
                      , menos <span className="dinheiro">{formatCents(netFoco.totalLiabilitiesCents)}</span> de
                      dívidas
                    </>
                  ) : null}
                  .
                </>
              )}
            </p>
            {/* Uma vista parcial tem de se anunciar. O número grande é o mesmo
                tipo de número do total, e quem chega por um link já com foco
                não tem como saber que está a ver uma parte. */}
            {foco !== "tudo" ? (
              <p className="mt-2 text-sm text-fg-muted">
                É uma parte. Ao todo tens{" "}
                <Link href="/patrimonio" className="text-fg underline underline-offset-4">
                  <span className="dinheiro">{formatCents(net.netCents)}</span>
                </Link>
                .
              </p>
            ) : null}

            {netFoco.investmentCostCents > 0 ? (
              <div className="mt-5 border-t border-hair pt-4">
                <p className="eyebrow">Ganho dos investimentos</p>
                <p
                  className={`mt-0.5 font-mono text-lg tnum ${
                    netFoco.investmentGainCents >= 0 ? "text-credit" : "text-debt"
                  }`}
                >
                  {netFoco.investmentGainCents >= 0 ? "+" : ""}
                  <span className="dinheiro">{formatCents(netFoco.investmentGainCents)}</span>
                </p>
                <p className="text-[0.8125rem] text-fg-muted">
                  sobre <span className="dinheiro">{formatCents(netFoco.investmentCostCents)}</span> que
                  custaram
                </p>
                {/*
                  Aqui é o CUSTO DO QUE AINDA SE TEM. Nos Ativos é o DINHEIRO
                  QUE JÁ ENTROU, com as posições já vendidas. São perguntas
                  diferentes e as duas fazem falta; chamar "investido" às duas
                  fazia um dos ecrãs parecer avariado.
                */}
                <ComoSeCalcula>
                  <p>
                    É o custo do que ainda tens. O &ldquo;dinheiro que entrou&rdquo;, nos Ativos, é
                    outra conta: soma todas as compras, incluindo as de posições já vendidas.
                  </p>
                </ComoSeCalcula>
              </div>
            ) : null}
            {netFoco.investmentsMissingPrice > 0 ? (
              <p className="mt-3 text-[0.8125rem] text-warn">
                {quantos(netFoco.investmentsMissingPrice, "investimento")} sem preço atual.{" "}
                {netFoco.investmentsMissingPrice === 1 ? "Conta" : "Contam"} pelo que{" "}
                {netFoco.investmentsMissingPrice === 1 ? "custou e fica" : "custaram e ficam"} fora do
                ganho.
              </p>
            ) : null}
          </div>

          <div className="min-w-0">
            <Suspense
              fallback={
                <div
                  className="h-72 animate-pulse rounded-inner bg-panel2/50"
                  role="status"
                  aria-label="A carregar o histórico"
                />
              }
            >
              <HistoricoDoPatrimonio
                spaceId={d.ctx.space.id}
                net={net}
                today={d.today}
                dados={{ stored: d.stored, trades: d.trades, splits: d.splits }}
                foco={foco}
              />
            </Suspense>
          </div>
        </section>
      )}

      {netFoco.byKind.length > 0 ? (
        <div className={temJuros ? "duas-colunas" : ""}>
          <section className="card p-5 sm:p-6">
            <h2 className="font-display text-lg font-semibold tracking-tight">Onde está</h2>
            <ul className="mt-2">
              {netFoco.byKind.map((k) => {
                const divida = k.kind === "divida";
                return (
                  <li key={k.kind} className={divida ? "mt-2 border-t border-hair pt-2" : ""}>
                    <Link
                      href={divida ? "/patrimonio/dividas" : "/patrimonio/ativos"}
                      className="group/tipo -mx-2 block rounded-inner px-2 py-2 transition-colors hover:bg-panel2/50"
                    >
                      <span className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
                        <span className="min-w-0 text-fg">{divida ? "Dívidas, a descontar" : k.label}</span>
                        <span className="shrink-0 font-mono tnum text-fg">
                          {divida ? "−" : ""}
                          <span className="dinheiro">{formatCents(k.totalCents)}</span>
                        </span>
                      </span>
                      <span className="block h-2 w-full overflow-hidden rounded-full bg-panel2">
                        {/* A dívida distingue-se pela cor apagada e pelo sinal:
                            dever a casa não é um alarme. */}
                        <span
                          className={`block h-full rounded-full ${divida ? "bg-fg-faint" : "bg-marca"}`}
                          style={{ width: `${Math.max(1.5, (k.totalCents / max) * 100)}%` }}
                        />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>

          {temJuros ? (
            <section className="card p-5 sm:p-6">
              <h2 className="font-display text-lg font-semibold tracking-tight">Juros num ano</h2>
              <dl className="mt-3 space-y-2 text-sm">
                {ratesFoco.annualDebtInterestCents > 0 ? (
                  <div className="flex items-baseline justify-between gap-3">
                    <dt className="text-fg-muted">Pagas</dt>
                    <dd className="font-mono text-lg tnum text-fg">
                      <span className="dinheiro">{formatCents(ratesFoco.annualDebtInterestCents)}</span>
                    </dd>
                  </div>
                ) : null}
                {ratesFoco.annualInterestCents > 0 ? (
                  <div className="flex items-baseline justify-between gap-3">
                    <dt className="text-fg-muted">Recebes</dt>
                    <dd className="font-mono text-lg tnum text-credit">
                      <span className="dinheiro">{formatCents(ratesFoco.annualInterestCents)}</span>
                    </dd>
                  </div>
                ) : null}
              </dl>
              <ComoSeCalcula className="mt-2">
                <p>
                  À taxa registada em cada um, sobre o valor de hoje. É a conta que responde a
                  amortizar ou investir: só compensa investir se render mais do que a dívida custa.
                </p>
              </ComoSeCalcula>
            </section>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

/**
 * O gráfico do histórico do património, num componente próprio para poder
 * fluir atrás de um Suspense.
 *
 * A fotografia grava-se na visita e não num cron: é idempotente (uma por dia
 * e por ambiente). Os bens e os movimentos vêm de cima, já lidos — passá-los
 * evita duas leituras completas repetidas em cada abertura do resumo.
 *
 * O preço são buracos nos períodos em que ninguém abriu a app, que o gráfico
 * mostra como buracos. A gravação vem primeiro para o ponto de hoje já entrar
 * na série. É a reconstrução mais cara do resumo, e não pode ser ela a segurar
 * o número de cima.
 */
async function HistoricoDoPatrimonio({
  spaceId,
  net,
  today,
  dados,
  foco,
}: {
  spaceId: string;
  net: Parameters<typeof captureNetWorthSnapshot>[1];
  today: string;
  dados: NonNullable<Parameters<typeof getNetWorthHistoryCompleto>[2]>;
  foco: Parameters<typeof snapshotsDoFoco>[1];
}) {
  // A fotografia gravada é sempre a do património INTEIRO. Ver `foco`.
  const captura = await captureNetWorthSnapshot(spaceId, net, today);
  const completo = await getNetWorthHistoryCompleto(spaceId, today, dados);
  /**
   * O gráfico segue o foco, e os pontos que não sabem repartir-se saem.
   *
   * As fotografias antigas — e todas as reconstruídas — só guardaram o total.
   * Reparti-lo pelas proporções de hoje desenhava uma linha de investimentos
   * que nunca existiu. Contam-se e dizem-se por baixo.
   */
  const { snapshots: doFoco, semReparticao } = snapshotsDoFoco(completo, foco);
  const series = buildNetWorthSeries(doFoco);
  /**
   * Os índices são calculados sobre os PONTOS DA SÉRIE, não sobre os
   * snapshots em bruto: a série agrupa por mês, os snapshots são um por dia,
   * e o gráfico desenha cada valor pela sua posição. São contexto e nunca
   * podem custar a página: se a fonte de cotações não responder, o gráfico
   * desenha-se na mesma.
   */
  const indices = await linhasDeIndice(series.points).catch(() => []);

  return (
    <>
      <NetWorthChart series={series} captura={captura} indices={indices} />
      {/* O buraco explicado. Sem isto, escolher "Investimentos" fazia o
          gráfico encolher para dois pontos sem razão à vista — e um gráfico
          que encolhe sozinho lê-se como avaria. */}
      {semReparticao > 0 ? (
        <p className="mt-2 text-[0.8125rem] text-fg-muted">
          {semReparticao === 1 ? "Uma fotografia mais antiga fica" : `${semReparticao} fotografias mais antigas ficam`}{" "}
          de fora: só guardaram o total, sem o repartir por tipo de bem.
        </p>
      ) : null}
    </>
  );
}
