import Link from "next/link";
import { getSpaceContext } from "@/lib/space";
import { PlanoAviso } from "@/components/PlanoAviso";
import { getRepository } from "@/lib/data";
import { AvisoDoRecibo } from "@/components/AvisoDoRecibo";
import { ExpenseRow } from "@/components/ExpenseRow";
import {
  BarraDeFiltros,
  CamposDeFiltros,
  ExpensesFilter,
  LimparFiltros,
} from "@/components/ExpensesFilter";
import { Cabecalho } from "@/components/ui/Cabecalho";
import { Vazio } from "@/components/ui/Vazio";
import { addDays, formatCents, hojeEmPortugal, quotasDaDespesa, type Expense } from "@/lib/domain";
import {
  agruparPorMes,
  foraDoTotal,
  lerFiltros,
  moradaDaLista,
  passaNosFiltros,
  porCategoria,
  quantosFiltros,
  quantosMeses,
  resumir,
  somaNoTotal,
} from "@/lib/despesas-lista";
import { quemDivide } from "@/lib/services/balance-service";
import { quantos } from "@/lib/texto";

export const metadata = { title: "Despesas · Rachar" };
export const dynamic = "force-dynamic";

/** Quantos meses se pedem à chegada, e quantos mais de cada vez. */
const MESES_AO_CHEGAR = 2;
const MESES_A_MAIS = 3;

function tituloDoDia(iso: string, hoje: string): string {
  if (iso === hoje) return "Hoje";
  if (iso === addDays(hoje, -1)) return "Ontem";
  const d = new Date(iso);
  const semana = d.toLocaleDateString("pt-PT", { weekday: "long", timeZone: "UTC" });
  return `${semana.charAt(0).toUpperCase()}${semana.slice(1)}, ${d.getUTCDate()}`;
}

function nomeDoMes(mes: string): string {
  const t = new Date(`${mes}-01`).toLocaleDateString("pt-PT", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export default async function DespesasPage({
  searchParams,
}: {
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const ctx = await getSpaceContext();
  const repo = getRepository();
  const hoje = hojeEmPortugal();
  const filtros = lerFiltros(searchParams);

  // As categorias e as despesas não dependem uma da outra: vão juntas.
  const [categories, lidas] = await Promise.all([
    repo.listCategories(ctx.space.id),
    repo.listExpenses({
      spaceId: ctx.space.id,
      viewerId: ctx.viewerMemberId,
      query: filtros.q || undefined,
      categoryId: filtros.categoryId || undefined,
      payerId: filtros.payerId || undefined,
      kind: filtros.kind || undefined,
      from: filtros.from || undefined,
      to: filtros.to || undefined,
    }),
  ]);

  // O total e os filtros contam SEMPRE tudo. Só o que se desenha é que vai por
  // meses: o que pesava na página era atravessar a rede com o histórico todo.
  const despesas = lidas.filter((e) => passaNosFiltros(e, filtros));
  const resumo = resumir(despesas);
  const meses = agruparPorMes(despesas);
  const pedidos = Math.max(MESES_AO_CHEGAR, Math.min(1200, Number(searchParams.meses) || 0));
  const mostrados = quantosMeses(meses, pedidos);
  const porMostrar = meses.slice(mostrados);

  const nomeDe = (id: string) => ctx.members.find((m) => m.id === id)?.name ?? id;
  const categoria = new Map(categories.map((c) => [c.id, c]));

  const { users, participatesFrom } = quemDivide(ctx.members);
  /** A tua parte, quando há uma: numa pessoal o valor já é todo de quem a fez. */
  const aTuaParte = (e: Expense): number | null =>
    e.kind === "shared" && users.includes(ctx.viewerMemberId) && users.length > 1
      ? (quotasDaDespesa(e, users, participatesFrom)[ctx.viewerMemberId] ?? 0)
      : null;
  const totalTeu = despesas
    .filter(somaNoTotal)
    .reduce((s, e) => s + (aTuaParte(e) ?? (e.ownerId === ctx.viewerMemberId ? e.amountCents : 0)), 0);

  const comFiltros = quantosFiltros(filtros) > 0;
  const soLer = ctx.viewerRole === "submitter";

  const avisoDeFora = foraDoTotal(despesas);

  return (
    <ExpensesFilter
      atual={filtros}
      categorias={categories.map((c) => ({ id: c.id, name: c.name }))}
      pessoas={ctx.members.map((m) => ({ id: m.id, name: m.name }))}
      hoje={hoje}
      resultados={resumo.quantas}
    >
      <div className="space-y-3 lg:space-y-6">
        <AvisoDoRecibo
          codigo={searchParams.aviso}
          vez={Date.now()}
          saida="Guarda o original e pede a quem aprova a despesa para o juntar."
        />
        {/* Quanto falta até ao tecto, quando já vale a pena saber. */}
        <PlanoAviso spaceId={ctx.space.id} plan={ctx.space.plan} kind="expenses" />

        <Cabecalho
          titulo="Despesas"
          frase={
            resumo.quantas > 0 ? (
              <>
                <span className="dinheiro whitespace-nowrap font-mono font-medium tnum text-fg">
                  {formatCents(resumo.totalCents)}
                </span>{" "}
                {resumo.quantas > resumo.foraDoTotal
                  ? `em ${quantos(resumo.quantas - resumo.foraDoTotal, "despesa")}${
                      avisoDeFora ? `, mais ${avisoDeFora}` : ""
                    }`
                  : `e ${avisoDeFora}`}
                {comFiltros ? (
                  <>
                    , com filtros.{" "}
                    <LimparFiltros className="-my-2 inline-flex min-h-[2.5rem] items-center font-medium text-marca-tinta hover:underline" />
                  </>
                ) : "."}
              </>
            ) : undefined
          }
        />

        <div className="duas-colunas">
          <div className="min-w-0 space-y-3 lg:space-y-4">
            <BarraDeFiltros />

            {meses.length === 0 ? (
              comFiltros ? (
                <Vazio icone="procurar" titulo="Nada com estes filtros" acao={<LimparFiltros className="btn-secondary" texto="Limpar filtros" />}>
                  Experimenta tirar um filtro ou procurar por outra palavra.
                </Vazio>
              ) : (
                <Vazio
                  icone="movimentos"
                  titulo="Ainda sem despesas"
                  acao={
                    <>
                      <Link href="/despesas/nova" className="btn-primary">Nova despesa</Link>
                      {soLer ? null : (
                        <Link href="/importar" className="btn-secondary">Importar extrato</Link>
                      )}
                    </>
                  }
                >
                  Aqui ficam todas, por mês, com quem pagou e a parte de cada pessoa. Regista a
                  primeira à mão{soLer ? "." : " ou traz várias de um extrato do banco."}
                </Vazio>
              )
            ) : (
              <div className="space-y-8">
                {meses.slice(0, mostrados).map((m) => (
                  <section key={m.mes} aria-labelledby={`mes-${m.mes}`}>
                    <div className="flex items-baseline justify-between gap-3 border-b border-hair pb-1.5">
                      <h2 id={`mes-${m.mes}`} className="min-w-0 font-display text-lg font-semibold tracking-tight">
                        {nomeDoMes(m.mes)}
                      </h2>
                      <p className="shrink-0 text-[0.8125rem] text-fg-muted">
                        <span className="mr-2">
                          {m.quantas > m.foraDoTotal ? (
                            <>
                              {quantos(m.quantas - m.foraDoTotal, "despesa")}
                              {/* No telemóvel di-lo a etiqueta da própria linha. */}
                              {m.foraDoTotal > 0 ? (
                                <span className="max-sm:hidden">
                                  , mais {foraDoTotal(m.dias.flatMap((d) => d.despesas))}
                                </span>
                              ) : null}
                            </>
                          ) : (
                            foraDoTotal(m.dias.flatMap((d) => d.despesas))
                          )}
                        </span>
                        <span className="dinheiro font-mono text-[0.9375rem] font-medium tnum text-fg">
                          {formatCents(m.totalCents)}
                        </span>
                      </p>
                    </div>
                    {m.dias.map((d) => (
                      <div key={d.dia} className="mt-2.5">
                        <h3 className="text-[0.8125rem] text-fg-muted">
                          <time dateTime={d.dia}>{tituloDoDia(d.dia, hoje)}</time>
                        </h3>
                        <ul>
                          {d.despesas.map((e) => {
                            const c = e.categoryId ? categoria.get(e.categoryId) : undefined;
                            return (
                              <ExpenseRow
                                key={e.id}
                                semData
                                soLer={soLer}
                                expense={e}
                                categoryName={c?.name ?? "Sem categoria"}
                                // O ícone vem da categoria: as criadas em cada ambiente têm o seu.
                                categoryIcon={c?.icon ?? null}
                                payerName={nomeDe(e.payerId)}
                                parteCents={aTuaParte(e)}
                              />
                            );
                          })}
                        </ul>
                      </div>
                    ))}
                  </section>
                ))}

                {/* O que ficou por desenhar diz-se sempre: um corte silencioso
                    lia-se como "não há mais". */}
                {porMostrar.length > 0 ? (
                  <div className="flex flex-col items-center gap-2 text-center">
                    <Link
                      href={moradaDaLista(filtros, { meses: String(mostrados + MESES_A_MAIS) })}
                      replace
                      scroll={false}
                      prefetch={false}
                      className="btn-secondary"
                    >
                      Mostrar mais antigas
                    </Link>
                    <p className="text-[0.8125rem] text-fg-muted">
                      Faltam {quantos(porMostrar.reduce((s, m) => s + m.quantas, 0), "despesa")}, de{" "}
                      {nomeDoMes(porMostrar[0]!.mes).toLowerCase()} para trás. Já contam no total.
                    </p>
                  </div>
                ) : null}
              </div>
            )}
          </div>

          {/* Só onde há largura para estar ao lado: por baixo de uma lista
              comprida ninguém o encontrava, e no telemóvel há a folha. */}
          <aside className="hidden space-y-5 xl:block" aria-label="Filtros e resumo">
            <section className="card p-5">
              <h2 className="mb-4 font-display text-lg font-semibold tracking-tight">Filtros</h2>
              <CamposDeFiltros />
            </section>
            {resumo.quantas > 0 ? (
              <Resumo
                parteCents={users.length > 1 && !soLer ? totalTeu : null}
                totalCents={resumo.totalCents}
                linhas={porCategoria(despesas).map((l) => ({
                  id: l.categoryId,
                  nome: categoria.get(l.categoryId)?.name ?? "Sem categoria",
                  cents: l.totalCents,
                }))}
                morada={(categoryId) => moradaDaLista({ ...filtros, categoryId })}
              />
            ) : null}
          </aside>
        </div>
      </div>
    </ExpensesFilter>
  );
}

const CATEGORIAS_NO_RESUMO = 6;

function Resumo({
  parteCents,
  totalCents,
  linhas,
  morada,
}: {
  parteCents: number | null;
  totalCents: number;
  linhas: { id: string; nome: string; cents: number }[];
  morada: (categoryId: string) => string;
}) {
  const maior = Math.max(1, ...linhas.map((l) => l.cents));
  return (
    <section className="card p-5">
      <h2 className="font-display text-lg font-semibold tracking-tight">Resumo desta lista</h2>
      <dl className="mt-3 space-y-1.5 text-sm">
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-fg-muted">Total</dt>
          <dd className="dinheiro font-mono tnum text-fg">{formatCents(totalCents)}</dd>
        </div>
        {parteCents !== null ? (
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-fg-muted">A tua parte</dt>
            <dd className="dinheiro font-mono tnum text-fg">{formatCents(parteCents)}</dd>
          </div>
        ) : null}
      </dl>
      {linhas.length > 1 ? (
        <>
          <h3 className="eyebrow mt-5">Por categoria</h3>
          <ul className="mt-2 space-y-1">
            {linhas.slice(0, CATEGORIAS_NO_RESUMO).map((l) => {
              const conteudo = (
                <>
                  <span className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 text-fg">{l.nome}</span>
                    <span className="dinheiro shrink-0 font-mono text-[0.8125rem] tnum text-fg-muted">
                      {formatCents(l.cents)}
                    </span>
                  </span>
                  <span aria-hidden className="mt-1.5 block h-1 overflow-hidden rounded-full bg-panel2">
                    <span
                      className="block h-full rounded-full bg-marca"
                      style={{ width: `${Math.max(0, (l.cents / maior) * 100)}%` }}
                    />
                  </span>
                </>
              );
              return (
                <li key={l.id || "sem"}>
                  {l.id ? (
                    <Link
                      href={morada(l.id)}
                      scroll={false}
                      prefetch={false}
                      className="-mx-2 block rounded-inner px-2 py-1.5 transition-colors hover:bg-panel2/60"
                    >
                      {conteudo}
                    </Link>
                  ) : (
                    // Não há filtro para "sem categoria": não leva a lado nenhum.
                    <div className="py-1.5">{conteudo}</div>
                  )}
                </li>
              );
            })}
          </ul>
          {linhas.length > CATEGORIAS_NO_RESUMO ? (
            <p className="mt-2 text-[0.8125rem] text-fg-muted">
              e mais {quantos(linhas.length - CATEGORIAS_NO_RESUMO, "categoria")}.
            </p>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
