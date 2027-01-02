import { redirect } from "next/navigation";
import { getSpaceContext } from "@/lib/space";
import { getRepository } from "@/lib/data";
import {
  hojeEmPortugal,
  buildSavingsRate,
  formatCents,
  INCOME_KIND_LABELS,
  isPassive,
  type IncomeKind,
} from "@/lib/domain";
import { mediaMensalDeRendimento, rendimentosPorMes } from "@/lib/domain/rendimentos-por-mes";
import { diaPorExtenso, nomeDoMes } from "@/lib/datas-por-extenso";
import { quantos } from "@/lib/texto";
import { AvisoAqui, ComAvisos } from "@/components/AvisoGravado";
import { ListaRendimentos } from "@/components/ListaRendimentos";
import { NovoRendimento } from "@/components/NovoRendimento";
import { Cabecalho } from "@/components/ui/Cabecalho";
import { ComoSeCalcula } from "@/components/ui/ComoSeCalcula";
import { Vazio } from "@/components/ui/Vazio";

export const metadata = { title: "Rendimentos · Rachar" };
export const dynamic = "force-dynamic";

/**
 * Rendimentos e taxa de poupança.
 *
 * Vive dentro da secção dos movimentos porque é a outra metade da mesma coisa:
 * o dinheiro que entra. Sem ele, a app só sabia para onde ia.
 */
export default async function RendimentosPage() {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") redirect("/despesas");

  const repo = getRepository();
  // Juntas: nenhuma precisa da outra, e eram duas latências somadas. Uma que
  // falhe fica null e não lista vazia: sem despesas lidas, a taxa de poupança
  // dava 100% com ar de resposta.
  const [income, expenses] = await Promise.all([
    repo.listIncome(ctx.space.id).catch(() => null),
    repo.listExpenses({ spaceId: ctx.space.id, viewerId: ctx.viewerMemberId }).catch(() => null),
  ]);

  const hoje = hojeEmPortugal();
  const month = hoje.slice(0, 7);
  const monthExpenses = (expenses ?? [])
    .filter((e) => e.status === "confirmed" && !e.deletedAt && e.transactionDate.slice(0, 7) === month)
    .reduce((s, e) => s + e.amountCents, 0);

  const rate = buildSavingsRate(income ?? [], monthExpenses, month);
  const media = mediaMensalDeRendimento(income ?? [], month);
  const esteMes = nomeDoMes(month).split(" ")[0];

  const porMes = rendimentosPorMes(income ?? []);
  // No princípio do mês ainda não entrou nada: mostra-se o último que teve.
  const mesDaOrigem = rate.byKind.length > 0 ? month : porMes.find((m) => m.mes < month)?.mes;
  const origem = mesDaOrigem ? buildSavingsRate(income ?? [], 0, mesDaOrigem).byKind : [];
  const maiorTipo = Math.max(...origem.map((x) => x.amountCents), 1);

  const meses = porMes.map((m) => ({
    mes: m.mes,
    nome: nomeDoMes(m.mes),
    totalCents: m.totalCents,
    itens: m.itens.map((i) => ({
      id: i.id,
      kind: i.kind,
      description: i.description,
      amountCents: i.amountCents,
      date: i.date,
      recurring: i.recurring,
      notes: i.notes ?? null,
      tipo: INCOME_KIND_LABELS[i.kind as IncomeKind] ?? i.kind,
      dia: diaPorExtenso(i.date, hoje),
      diaDoMes: Number(i.date.slice(8, 10)),
    })),
  }));

  return (
    <ComAvisos>
      <div className="space-y-6">
        <Cabecalho
          titulo="Rendimentos"
          frase="O dinheiro que entra: ordenado, extras, juros, dividendos e rendas."
          acoes={<NovoRendimento hoje={hoje} />}
        />
        <AvisoAqui lugar="topo" />

        {income === null ? (
          <p role="alert" className="card p-5 text-sm text-fg">
            Não foi possível ler os rendimentos agora. O que registaste não se perdeu: volta a abrir
            a página daqui a pouco.
          </p>
        ) : (
          <div className={income.length > 0 ? "duas-colunas" : ""}>
            {income.length > 0 ? (
              <section className="card p-5 sm:p-6 xl:col-span-2">
                <div className="flex flex-wrap items-end gap-x-12 gap-y-4">
                  <div>
                    <p className="eyebrow">Entrou em {esteMes}</p>
                    <p className="mt-1 font-display text-4xl font-semibold tracking-tight tnum sm:text-5xl">
                      <span className="dinheiro">{formatCents(rate.incomeCents)}</span>
                    </p>
                  </div>
                  {media ? (
                    <div>
                      <p className="eyebrow">Média por mês</p>
                      <p className="mt-1 font-display text-2xl font-semibold tracking-tight tnum">
                        <span className="dinheiro">{formatCents(media.mediaCents)}</span>
                      </p>
                      <p className="text-[0.8125rem] text-fg-muted">
                        {media.meses === 1
                          ? "só com o mês passado"
                          : `últimos ${quantos(media.meses, "mês completo", "meses completos")}`}
                        {media.semNada > 0
                          ? `, ${media.semNada === 1 ? "um deles" : `${media.semNada} deles`} sem nada registado`
                          : ""}
                      </p>
                    </div>
                  ) : null}
                </div>

                <div className="mt-4 border-t border-hair2 pt-4 text-sm leading-relaxed text-fg-muted">
                  {expenses === null ? (
                    <p role="alert" className="text-fg">
                      Não foi possível ler as despesas agora, por isso falta a taxa de poupança.
                    </p>
                  ) : rate.ratePct === null ? (
                    <p>
                      Ainda não registaste nada em {esteMes}. Quando registares, aparece aqui quanto
                      ficou por gastar.
                    </p>
                  ) : rate.savedCents < 0 ? (
                    <p>
                      Saíram <span className="dinheiro text-fg">{formatCents(rate.expensesCents)}</span>:
                      até agora, <span className="dinheiro text-debt">{formatCents(-rate.savedCents)}</span>{" "}
                      a mais do que entrou.
                    </p>
                  ) : (
                    <p>
                      Saíram <span className="dinheiro text-fg">{formatCents(rate.expensesCents)}</span> e
                      ficaram <span className="dinheiro text-credit">{formatCents(rate.savedCents)}</span>:
                      uma taxa de poupança de{" "}
                      <span className="font-medium text-credit">{Math.round(rate.ratePct)}%</span> até
                      agora.
                    </p>
                  )}
                  <ComoSeCalcula className="mt-1">
                    <p>
                      A taxa de poupança é o que ficou a dividir pelo que entrou, só com o que está
                      registado neste mês. As despesas por confirmar não contam.
                    </p>
                    <p>
                      A média usa os meses já completos, até doze. Um mês sem nada registado conta como
                      zero, e o mês a decorrer fica de fora porque ainda não acabou.
                    </p>
                  </ComoSeCalcula>
                </div>
              </section>
            ) : null}

            <ListaRendimentos
              meses={meses}
              hoje={hoje}
              vazio={
                <Vazio icone="patrimonio" titulo="Quanto entra por mês?">
                  <p>
                    Regista o que recebeste, a começar pelo último ordenado. Com isso a app diz-te quanto
                    entra em média e que parte fica por gastar.
                  </p>
                </Vazio>
              }
            />

            {origem.length > 0 && mesDaOrigem ? (
              <aside className="card p-5" aria-labelledby="de-onde-veio">
                <h2 id="de-onde-veio" className="font-display text-base font-semibold tracking-tight">
                  De onde veio, em {nomeDoMes(mesDaOrigem)}
                </h2>
                <ul className="mt-4 space-y-3">
                  {origem.map((k) => (
                    <li key={k.kind}>
                      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
                        <span className="min-w-0 text-fg">{k.label}</span>
                        <span className="shrink-0 font-mono tnum text-fg">
                          <span className="dinheiro">{formatCents(k.amountCents)}</span>
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-panel2">
                        <div
                          className={`h-full rounded-full ${isPassive(k.kind) ? "bg-marca" : "bg-marca/50"}`}
                          style={{ width: `${Math.max(2, (k.amountCents / maiorTipo) * 100)}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>

                {rate.passiveIncomeCents > 0 ? (
                  <div className="mt-4 border-t border-hair2 pt-3">
                    <p className="text-sm leading-relaxed text-fg-muted">
                      <span className="dinheiro text-fg">{formatCents(rate.passiveIncomeCents)}</span>{" "}
                      entraram sem ser do trabalho (juros, dividendos, rendas)
                      {expenses !== null && rate.passiveCoveragePct !== null ? (
                        <>
                          , e pagam{" "}
                          <span className="text-fg">{Math.round(rate.passiveCoveragePct)}%</span> das
                          despesas deste mês
                        </>
                      ) : null}
                      .
                    </p>
                    <ComoSeCalcula titulo="Porque é que isto interessa">
                      <p>
                        É o mesmo indicador da independência financeira, mas com dinheiro que entrou
                        mesmo, em vez de uma projeção sobre o património.
                      </p>
                    </ComoSeCalcula>
                  </div>
                ) : null}
              </aside>
            ) : null}
          </div>
        )}
      </div>
    </ComAvisos>
  );
}
