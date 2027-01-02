import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSpaceContext } from "@/lib/space";
import { getRepository } from "@/lib/data";
import {
  getSpaceReport,
  REPORT_PERIODS,
  type ReportPeriodId,
  type Slice,
  type SpaceReport,
} from "@/lib/services/reports-service";
import {
  formatCents,
  hojeEmPortugal,
  proporJuncoes,
  type BaselineMode,
  type MonthComparison,
} from "@/lib/domain";
import {
  conclusaoDaEvolucao,
  conclusaoDasMedias,
  conclusaoDoMes,
  mesesSeguidos,
  mesPorExtenso,
  variacao,
  type Pedaco,
} from "@/lib/domain/frase-relatorio";
import { quantos } from "@/lib/texto";
import { MonthlyChart } from "@/components/MonthlyChart";
import { CategoryAverages, TotalDoMes } from "@/components/CategoryAverages";
import { JuntarComerciantes } from "@/components/JuntarComerciantes";
import { Barra } from "@/components/relatorios/Barra";
import { EscolhaEmMenu } from "@/components/relatorios/EscolhaEmMenu";
import { Frase } from "@/components/relatorios/Frase";
import { Avatar } from "@/components/ui/Avatar";
import { Cabecalho } from "@/components/ui/Cabecalho";
import { ComoSeCalcula } from "@/components/ui/ComoSeCalcula";
import { Icone } from "@/components/ui/Icones";
import { Segmentos } from "@/components/ui/Segmentos";
import { Vazio } from "@/components/ui/Vazio";

export type ReportView = "resumo" | "categorias" | "evolucao";

export interface ReportSearchParams {
  periodo?: string;
  comparar?: string;
  media?: string;
  /** Nas Categorias: "comerciantes" em vez de categorias. */
  por?: string;
}

/** O título é o do menu: quem carrega em "Em que gasto" chega a "Em que gasto". */
const VISTAS: Record<ReportView, { titulo: string; caminho: string }> = {
  resumo: { titulo: "Em que gasto", caminho: "/relatorios" },
  categorias: { titulo: "Categorias", caminho: "/relatorios/categorias" },
  evolucao: { titulo: "Evolução", caminho: "/relatorios/evolucao" },
};

const COMPARISONS = [
  { id: "previous", label: "Mês anterior" },
  { id: "average", label: "Média" },
  { id: "yoy", label: "Mesmo mês do ano passado" },
] as const;

// Janela das médias: quantos meses anteriores entram na conta.
const AVERAGE_WINDOWS = [3, 6, 12] as const;

/** Só os maiores: a lista completa de comerciantes seria ruído. */
const COMERCIANTES_A_VISTA = 10;

interface Escolhas {
  periodo: ReportPeriodId;
  comparar: BaselineMode;
  media: 3 | 6 | 12;
  por: "categorias" | "comerciantes";
}

type Href = (patch: Partial<Escolhas>) => string;

/**
 * Conteúdo dos relatórios, dividido em três vistas, cada uma a responder a uma
 * pergunta: em que gasto, como está cada categoria face ao costume, e como
 * evoluiu.
 *
 * Todas começam pela resposta em frase. Os controlos e o detalhe vêm depois.
 */
export async function ReportsContent({
  view,
  searchParams,
}: {
  view: ReportView;
  searchParams: ReportSearchParams;
}) {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") redirect("/despesas");

  const escolhas: Escolhas = {
    periodo: REPORT_PERIODS.find((p) => p.id === searchParams.periodo)?.id ?? "12m",
    comparar: COMPARISONS.find((c) => c.id === searchParams.comparar)?.id ?? "previous",
    media: AVERAGE_WINDOWS.find((w) => w === Number(searchParams.media)) ?? 3,
    por: searchParams.por === "comerciantes" ? "comerciantes" : "categorias",
  };
  const href = fazerHref(VISTAS[view].caminho, escolhas);

  // Uma leitura só, servida à frase e ao corpo, que esperam por ela em sítios
  // diferentes da página.
  const relatorio = getRepository()
    .listCategories(ctx.space.id)
    .then((categorias) =>
      getSpaceReport(
        ctx.space.id,
        ctx.viewerMemberId,
        ctx.members,
        categorias,
        escolhas.periodo,
        escolhas.comparar,
        escolhas.media,
      ),
    );
  const comum = { relatorio, escolhas, href };
  const varios = ctx.members.length > 1;

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Cabecalho
          titulo={VISTAS[view].titulo}
          acoes={<ExportarCsv className="hidden sm:inline-flex" />}
        />
        <Suspense fallback={<FraseAEncher />}>
          <Conclusao view={view} varios={varios} {...comum} />
        </Suspense>
      </div>

      {/* Fora do Suspense: o que se pode escolher fica logo clicável, e o
          trabalho caro (todas as despesas) chega quando chegar. */}
      {view === "categorias" ? (
        <Segmentos
          rotulo="O que comparar"
          atual={escolhas.por}
          opcoes={[
            { id: "categorias", label: "Categorias", href: href({ por: "categorias" }) },
            { id: "comerciantes", label: "Comerciantes", href: href({ por: "comerciantes" }) },
          ]}
        />
      ) : (
        <Segmentos
          rotulo="Período"
          atual={escolhas.periodo}
          opcoes={REPORT_PERIODS.map((p) => ({ id: p.id, label: p.label, href: href({ periodo: p.id }) }))}
        />
      )}

      <Suspense fallback={<RelatorioAEncher />}>
        {view === "categorias" ? (
          <Categorias spaceId={ctx.space.id} {...comum} />
        ) : view === "evolucao" ? (
          <Evolucao {...comum} />
        ) : (
          <EmQueGasto {...comum} />
        )}
      </Suspense>

      <ExportarCsv className="sm:hidden" />
    </div>
  );
}

interface Parte {
  relatorio: Promise<SpaceReport>;
  escolhas: Escolhas;
  href: Href;
}

/** Mantém as outras escolhas ao mudar uma. */
function fazerHref(caminho: string, atuais: Escolhas): Href {
  return (patch) => {
    const e = { ...atuais, ...patch };
    const p = new URLSearchParams();
    if (e.periodo !== "12m") p.set("periodo", e.periodo);
    if (e.comparar !== "previous") p.set("comparar", e.comparar);
    if (e.media !== 3) p.set("media", String(e.media));
    if (e.por !== "categorias") p.set("por", e.por);
    return p.size > 0 ? `${caminho}?${p}` : caminho;
  };
}

function ExportarCsv({ className }: { className: string }) {
  return (
    <a href="/api/export" className={`btn-secondary ${className}`}>
      Exportar CSV
    </a>
  );
}

/** Os meses do período escolhido, seguidos, com zero onde não houve despesas. */
function mesesDoPeriodo(report: SpaceReport) {
  const primeiro = report.byMonth[0]?.key;
  return primeiro ? mesesSeguidos(report.comparison.series.filter((p) => p.ym >= primeiro)) : [];
}

const emCurso = (c: MonthComparison) => (c.partial ? c.currentMonth : null);

const noPeriodo = (report: SpaceReport, periodo: ReportPeriodId) =>
  periodo === "tudo" ? "desde o início" : `nos últimos ${report.periodLabel}`;

async function Conclusao({
  view,
  varios,
  relatorio,
  escolhas,
  href,
}: Parte & { view: ReportView; varios: boolean }) {
  const report = await relatorio;
  const quem = { hoje: hojeEmPortugal(), varios };
  const c = report.comparison;

  const frase: Pedaco[] | null =
    view === "resumo"
      ? conclusaoDoMes(c, quem)
      : view === "evolucao"
        ? // Com um mês só não há costume nem mês mais caro: diz-se esse mês.
          (conclusaoDaEvolucao(mesesDoPeriodo(report), { ...quem, emCurso: emCurso(c) }) ??
          conclusaoDoMes(c, quem))
        : conclusaoDasMedias(
            escolhas.por === "comerciantes" ? report.merchantAverages : report.categoryAverages,
            quem,
          );
  if (!frase) return null;

  const metaPassada = view === "categorias" && report.categoryAverages.total?.goalState === "over";
  return (
    <div>
      <Frase pedacos={frase} />
      {metaPassada ? (
        <p className="mt-1.5 text-sm text-warn">
          A meta para o mês todo já foi passada em{" "}
          <span className="dinheiro">
            {formatCents(-(report.categoryAverages.total!.goalRemainingCents ?? 0))}
          </span>
          .
        </p>
      ) : null}
      {view === "resumo" ? (
        <EscolhaEmMenu
          rotulo="Comparar com"
          atual={escolhas.comparar}
          opcoes={COMPARISONS.map((o) => ({ ...o, href: href({ comparar: o.id }) }))}
        />
      ) : view === "categorias" ? (
        <EscolhaEmMenu
          rotulo="Comparar com"
          atual={String(escolhas.media)}
          opcoes={AVERAGE_WINDOWS.map((w) => ({
            id: String(w),
            label: `Média de ${w} meses`,
            href: href({ media: w }),
          }))}
        />
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------- Em que gasto */

async function EmQueGasto({ relatorio, escolhas, href }: Parte) {
  const report = await relatorio;
  if (report.count === 0) return <SemDespesas report={report} href={href} />;
  const c = report.comparison;
  const quando = noPeriodo(report, escolhas.periodo);

  return (
    <div className="duas-colunas">
      <div className="space-y-5">
        <section className="card p-5 sm:p-6">
          <h2 className="eyebrow">Total {quando}</h2>
          <p className="mt-1 font-display text-4xl font-semibold tracking-tight">
            <span className="dinheiro">{formatCents(report.totalCents)}</span>
          </p>
          <p className="mt-1 text-sm text-fg-muted">{quantos(report.count, "despesa")}</p>
          <dl className="mt-4 grid gap-x-6 gap-y-2 border-t border-hair2 pt-4 sm:grid-cols-3">
            {[
              { nome: "A tua parte", cents: report.myShareCents },
              { nome: "Partilhadas", cents: report.sharedCents },
              { nome: "Pessoais, só tuas", cents: report.personalCents },
            ].map((l) => (
              <div key={l.nome} className="flex items-baseline justify-between gap-3 sm:block">
                <dt className="text-[0.8125rem] text-fg-muted">{l.nome}</dt>
                <dd className="font-mono text-sm tnum text-fg sm:mt-0.5 sm:text-base">
                  <span className="dinheiro">{formatCents(l.cents)}</span>
                </dd>
              </div>
            ))}
          </dl>
          <ComoSeCalcula titulo="O que é a tua parte" className="mt-2">
            <p>A tua quota nas despesas partilhadas, mais as tuas pessoais inteiras.</p>
          </ComoSeCalcula>
        </section>

        <section className="card p-5 sm:p-6">
          <h2 className="eyebrow mb-4">Por categoria, {quando}</h2>
          <ListaDeBarras slices={report.byCategory} />
          {report.byMerchant.length > 0 ? (
            <details className="group/com mt-3 border-t border-hair2 pt-2">
              <summary className="inline-flex min-h-[2.5rem] cursor-pointer list-none items-center gap-1 text-sm text-fg-muted hover:text-fg [&::-webkit-details-marker]:hidden">
                <Icone
                  nome="seta"
                  tamanho={14}
                  className="transition-transform duration-150 group-open/com:rotate-90"
                />
                Onde se gastou mais, por comerciante
              </summary>
              <div className="pt-2">
                <ListaDeBarras slices={report.byMerchant} />
              </div>
            </details>
          ) : null}
        </section>
      </div>

      <div className="space-y-5">
        <section className="card p-5 sm:p-6">
          <h2 className="sr-only">Gasto por mês</h2>
          <MonthlyChart
            meses={mesesDoPeriodo(report)}
            emCurso={emCurso(c)}
            ateAoDia={c.throughDay}
            // Com "mês anterior" a linha repetia a coluna do lado.
            referencia={
              c.baseline === "average" ? { cents: c.baselineTotalCents, label: c.baselineLabel } : null
            }
          />
        </section>
        <OQueMudou c={c} />
      </div>
    </div>
  );
}

/**
 * As categorias que mais mexeram, contra a referência escolhida lá em cima.
 *
 * Gastar mais ou menos não é ganho nem perda: a seta diz o sentido e a cor fica
 * de fora, que aqui o verde e o vermelho são saldo.
 */
function OQueMudou({ c }: { c: MonthComparison }) {
  const rows = c.categories
    .filter((r) => r.deltaCents !== 0 && (r.currentCents > 0 || r.previousCents > 0))
    .slice(0, 6);
  if (!c.currentMonth || c.baselineTotalCents === 0 || rows.length === 0) return null;
  return (
    <section className="card p-5 sm:p-6">
      <h2 className="eyebrow">O que mudou em {mesPorExtenso(c.currentMonth, hojeEmPortugal())}</h2>
      <p className="mt-0.5 text-xs text-fg-muted">
        Comparado com {c.baselineLabel}
      </p>
      <ul className="mt-3 divide-y divide-hair2">
        {rows.map((r) => {
          const v = variacao(r.currentCents, r.previousCents);
          return (
            <li key={r.key} className="flex items-baseline justify-between gap-3 py-2.5 text-sm last:pb-0">
              <span className="min-w-0">
                <span className="block text-fg">{r.label}</span>
                <span className="text-xs text-fg-muted">
                  <span className="dinheiro tnum">{formatCents(r.currentCents)}</span>, antes{" "}
                  <span className="dinheiro tnum">{formatCents(r.previousCents)}</span>
                </span>
              </span>
              <span className="shrink-0 text-fg-muted">
                <span className="sr-only">{v.porExtenso}</span>
                <span aria-hidden className="tnum">{v.seta} {v.texto}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* --------------------------------------------------------------- Categorias */

async function Categorias({ relatorio, escolhas, spaceId }: Parte & { spaceId: string }) {
  const report = await relatorio;
  const deComerciantes = escolhas.por === "comerciantes";
  const a = deComerciantes ? report.merchantAverages : report.categoryAverages;
  const comAlgo = a.rows.filter(
    (r) => r.currentCents !== 0 || r.averageCents !== 0 || (r.yoyCents ?? 0) !== 0 || r.goalCents !== null,
  );
  if (!a.currentMonth || comAlgo.length === 0) return <AmbienteVazio />;
  const rows = deComerciantes ? comAlgo.slice(0, COMERCIANTES_A_VISTA) : comAlgo;

  return (
    <div className="duas-colunas">
      <section className="card pb-1 pt-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 pb-2">
          <h2 className="eyebrow">
            {deComerciantes ? "Comerciantes" : "Categorias"} em{" "}
            {mesPorExtenso(a.currentMonth, hojeEmPortugal())}
            {a.partial ? ` até dia ${a.throughDay}` : ""}
          </h2>
          {a.monthsCounted > 0 ? (
            <p className="flex items-center gap-2 text-xs text-fg-muted">
              <span aria-hidden className="h-3.5 w-0.5 rounded-full bg-fg" />
              média de {quantos(a.monthsCounted, "mês", "meses")}
              {a.partial ? " até ao mesmo dia" : ""}
            </p>
          ) : null}
        </div>
        <CategoryAverages averages={a} rows={rows} editable={!deComerciantes} />
        {comAlgo.length > rows.length ? (
          <p className="border-t border-hair2 px-5 py-3 text-xs text-fg-muted">
            Os {rows.length} maiores de {comAlgo.length} comerciantes.
          </p>
        ) : null}
      </section>

      <div className="space-y-5">
        <TotalDoMes averages={report.categoryAverages} />
        {deComerciantes && report.merchantGroups.length > 0 ? (
          <JuntarComerciantes
            key={spaceId}
            spaceId={spaceId}
            grupos={report.merchantGroups}
            propostas={proporJuncoes(report.merchantGroups)}
          />
        ) : null}
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- Evolução */

async function Evolucao({ relatorio, escolhas, href }: Parte) {
  const report = await relatorio;
  if (report.count === 0) return <SemDespesas report={report} href={href} />;
  const c = report.comparison;
  return (
    <div className="duas-colunas">
      <section className="card p-5 sm:p-6">
        <h2 className="sr-only">Gasto por mês</h2>
        <MonthlyChart
          meses={mesesDoPeriodo(report)}
          emCurso={emCurso(c)}
          ateAoDia={c.throughDay}
          comLista
        />
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="eyebrow mb-4">Quem pagou, {noPeriodo(report, escolhas.periodo)}</h2>
        <ListaDeBarras slices={report.byPayer} pessoas />
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------- Comuns */

function ListaDeBarras({ slices, pessoas = false }: { slices: Slice[]; pessoas?: boolean }) {
  const max = Math.max(1, ...slices.map((s) => Math.abs(s.amountCents)));
  const total = slices.reduce((s, x) => s + x.amountCents, 0);
  return (
    <ul className="space-y-4">
      {slices.map((s) => (
        <li key={s.key} className="flex items-center gap-3">
          {pessoas ? <Avatar id={s.key} nome={s.label} /> : null}
          <div className="min-w-0 flex-1">
            <p className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 text-fg">
                <span className="block first-letter:uppercase">{s.label}</span>
              </span>
              <span className="shrink-0">
                {pessoas && total > 0 && s.amountCents > 0 ? (
                  <span className="mr-2.5 text-xs text-fg-muted tnum">
                    {Math.round((s.amountCents / total) * 100)}%
                  </span>
                ) : null}
                <span className="font-mono tnum text-fg">
                  <span className="dinheiro">{formatCents(s.amountCents)}</span>
                </span>
              </span>
            </p>
            <Barra valor={s.amountCents} max={max} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Nada neste período, mas há para trás: diz até quando e deixa lá ir. */
function SemDespesas({ report, href }: { report: SpaceReport; href: Href }) {
  const ultimo = report.comparison.currentMonth;
  if (!ultimo) return <AmbienteVazio />;
  return (
    <Vazio
      icone="analise"
      titulo={`Sem despesas nos últimos ${report.periodLabel}`}
      acao={
        <Link href={href({ periodo: "tudo" })} scroll={false} className="btn-secondary">
          Ver desde o início
        </Link>
      }
    >
      As mais recentes são de {mesPorExtenso(ultimo)}.
    </Vazio>
  );
}

function AmbienteVazio() {
  return (
    <Vazio
      icone="analise"
      titulo="Ainda não há despesas para analisar"
      acao={
        <Link href="/despesas/nova" className="btn-primary">
          Registar uma despesa
        </Link>
      }
    >
      Com a primeira despesa confirmada, vês aqui para onde vai o dinheiro.
    </Vazio>
  );
}

function FraseAEncher() {
  return (
    <div className="space-y-2.5 pt-1" aria-hidden>
      <div className="h-6 w-full max-w-xl animate-pulse rounded bg-panel2" />
      <div className="h-6 w-2/3 max-w-sm animate-pulse rounded bg-panel2" />
    </div>
  );
}

/** As esperas com a forma do que vai aparecer, para a página não saltar. */
function RelatorioAEncher() {
  return (
    <div className="duas-colunas" aria-busy="true" aria-live="polite">
      <span className="sr-only">A preparar o relatório…</span>
      <div className="card h-96 animate-pulse" />
      <div className="card h-64 animate-pulse" />
    </div>
  );
}
