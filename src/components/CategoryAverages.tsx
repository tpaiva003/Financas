import { saveSpendingGoalAction } from "@/app/(app)/actions/categorias";
import { Icone } from "@/components/ui/Icones";
import { Barra } from "@/components/relatorios/Barra";
import { formatCents, SEM_CATEGORIA, type AverageRow, type AveragesResult } from "@/lib/domain";
import { mediaComparavel, mesPorExtenso, variacao } from "@/lib/domain/frase-relatorio";

/** Valor em euros para pré-preencher o campo da meta (formato europeu). */
function euros(cents: number | null): string {
  if (cents === null) return "";
  return (cents / 100).toFixed(2).replace(".", ",");
}

const ateDia = (a: AveragesResult) => (a.partial ? ` até dia ${a.throughDay}` : "");

/**
 * Cada categoria (ou comerciante) numa linha: o valor do mês, a barra e a
 * distância à média, que é o traço por cima dela.
 *
 * O que se consulta de vez em quando (o mesmo mês do ano passado, a meta) abre
 * ao tocar na linha. Estava tudo à vista, e cada linha tinha cinco números.
 *
 * Com o mês a meio, a média e o ano passado são cortados no mesmo dia: 5 € a 5
 * de agosto contra um mês inteiro lia-se como poupança.
 */
export function CategoryAverages({
  averages,
  rows,
  editable,
}: {
  averages: AveragesResult;
  rows: AverageRow[];
  /** Só as categorias têm meta. */
  editable: boolean;
}) {
  // Uma escala só para todas as linhas: assim as barras também se comparam
  // entre si ("gasto mais no supermercado do que em transportes").
  const max = Math.max(
    1,
    ...rows.map((r) => Math.max(Math.abs(r.currentCents), mediaComparavel(r, averages.partial))),
  );
  const temMedia = averages.monthsCounted > 0;

  return (
    <ul className="divide-y divide-hair2">
      {rows.map((r) => {
        const media = mediaComparavel(r, averages.partial);
        const v = variacao(r.currentCents, media);
        return (
          <li key={r.key}>
            <details className="group/linha">
              <summary className="cursor-pointer list-none rounded-inner px-5 py-3.5 transition-colors hover:bg-panel2/40 [&::-webkit-details-marker]:hidden">
                <span className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0 text-fg">
                    <span className="block first-letter:uppercase">{r.label}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2 font-mono tnum text-fg">
                    <span className="dinheiro">{formatCents(r.currentCents)}</span>
                    <Icone
                      nome="seta"
                      tamanho={14}
                      className="shrink-0 text-fg-faint transition-transform duration-150 group-open/linha:rotate-90"
                    />
                  </span>
                </span>
                <span className="my-2 block">
                  <Barra valor={r.currentCents} max={max} marca={temMedia ? media : null} />
                </span>
                {temMedia ? (
                  <span className="flex items-baseline justify-between gap-3 text-xs text-fg-muted">
                    <span>
                      média <span className="dinheiro tnum">{formatCents(media)}</span>
                    </span>
                    <span className="pr-[1.375rem]">
                      <span className="sr-only">{v.porExtenso}{v.seta ? " do que a média" : ""}</span>
                      <span aria-hidden className="tnum">{v.seta} {v.texto}</span>
                    </span>
                  </span>
                ) : null}
                <EstadoDaMeta row={r} />
              </summary>
              <div className="space-y-3 px-5 pb-5 pt-1">
                <Comparacoes row={r} averages={averages} />
                {/* A meta grava-se numa categoria; "Sem categoria" não é nenhuma. */}
                {editable && r.key !== SEM_CATEGORIA ? <Meta row={r} /> : null}
              </div>
            </details>
          </li>
        );
      })}
    </ul>
  );
}

/** O mês todo num cartão: as mesmas comparações das linhas, e a meta geral. */
export function TotalDoMes({ averages }: { averages: AveragesResult }) {
  const row = averages.total;
  if (!row || !averages.currentMonth) return null;
  const media = mediaComparavel(row, averages.partial);
  return (
    <section className="card space-y-3 p-5">
      <div>
        <h2 className="eyebrow">
          Total de {mesPorExtenso(averages.currentMonth)}
          {ateDia(averages)}
        </h2>
        <p className="mt-1 font-display text-2xl font-semibold tracking-tight">
          <span className="dinheiro">{formatCents(row.currentCents)}</span>
        </p>
      </div>
      <Barra
        valor={row.currentCents}
        max={Math.max(Math.abs(row.currentCents), media)}
        marca={averages.monthsCounted > 0 ? media : null}
      />
      <EstadoDaMeta row={row} />
      <Comparacoes row={row} averages={averages} comMedia />
      <Meta row={row} />
    </section>
  );
}

function Comparacoes({
  row,
  averages,
  comMedia = false,
}: {
  row: AverageRow;
  averages: AveragesResult;
  /** Nas linhas a média comparável já está à vista; aqui só se repete no total. */
  comMedia?: boolean;
}) {
  const { partial, monthsCounted, yoyMonth } = averages;
  const nomeDaMedia = `Média de ${monthsCounted} ${monthsCounted === 1 ? "mês" : "meses"}`;
  const linhas: { nome: string; cents: number; base?: boolean }[] = [];
  if (monthsCounted > 0) {
    if (comMedia) {
      linhas.push({ nome: `${nomeDaMedia}${ateDia(averages)}`, cents: mediaComparavel(row, partial), base: true });
    }
    // O mês inteiro mostra onde isto costuma ir dar.
    if (partial) linhas.push({ nome: `${nomeDaMedia}, mês inteiro`, cents: row.averageCents });
  }
  if (row.yoyToDayCents !== null && yoyMonth) {
    const mes = mesPorExtenso(yoyMonth);
    linhas.push({ nome: `${mes}${ateDia(averages)}`, cents: row.yoyToDayCents, base: true });
    if (partial) linhas.push({ nome: `${mes}, mês inteiro`, cents: row.yoyCents ?? 0 });
  }
  if (linhas.length === 0) {
    return (
      <p className="text-xs text-fg-muted">
        {monthsCounted === 0
          ? "A média aparece a partir do segundo mês, e a comparação com o ano passado ao fim de um ano."
          : "Ainda não há despesas do mesmo mês do ano passado para comparar."}
      </p>
    );
  }
  return (
    <dl className="space-y-1.5 text-[0.8125rem]">
      {linhas.map((l) => {
        const v = l.base ? variacao(row.currentCents, l.cents) : null;
        return (
          <div key={l.nome} className="flex items-baseline justify-between gap-3">
            <dt className="min-w-0 text-fg-muted first-letter:uppercase">{l.nome}</dt>
            <dd className="flex shrink-0 items-baseline gap-2.5">
              {v ? (
                <span className="text-xs text-fg-muted">
                  <span className="sr-only">{v.porExtenso}</span>
                  <span aria-hidden className="tnum">{v.seta} {v.texto}</span>
                </span>
              ) : null}
              <span className="font-mono tnum text-fg">
                <span className="dinheiro">{formatCents(l.cents)}</span>
              </span>
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

/** Só aparece quando há meta. Passá-la é um aviso, e por isso está sempre à vista. */
function EstadoDaMeta({ row }: { row: AverageRow }) {
  if (row.goalCents === null || row.goalRemainingCents === null) return null;
  return row.goalState === "over" ? (
    <span className="mt-1 block text-xs text-warn">
      Passou a meta de <span className="dinheiro">{formatCents(row.goalCents)}</span> em{" "}
      <span className="dinheiro">{formatCents(-row.goalRemainingCents)}</span>
    </span>
  ) : (
    <span className="mt-1 block text-xs text-fg-muted">
      {Math.round(row.goalPct ?? 0)}% da meta de{" "}
      <span className="dinheiro">{formatCents(row.goalCents)}</span>, faltam{" "}
      <span className="dinheiro">{formatCents(row.goalRemainingCents)}</span>
    </span>
  );
}

function Meta({ row }: { row: AverageRow }) {
  const id = `goal-${row.key}`;
  return (
    <details className="group/meta">
      <summary className="inline-flex min-h-[2.5rem] cursor-pointer list-none items-center gap-1 text-[0.8125rem] text-fg-muted hover:text-fg [&::-webkit-details-marker]:hidden">
        <Icone
          nome="seta"
          tamanho={14}
          className="shrink-0 transition-transform duration-150 group-open/meta:rotate-90"
        />
        {row.goalCents === null ? "Definir meta mensal" : "Alterar a meta mensal"}
      </summary>
      <form action={saveSpendingGoalAction} className="mt-1">
        <input type="hidden" name="categoryId" value={row.key} />
        <label className="label" htmlFor={id}>
          Meta mensal{row.key === "__total__" ? " para tudo" : ` de ${row.label}`}
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <input
              key={`goal:${row.key}:${row.goalCents ?? ""}`}
              id={id}
              name="amount"
              inputMode="decimal"
              defaultValue={euros(row.goalCents)}
              placeholder="sem meta"
              pattern="\s*|[\d\s.,€]*[1-9][\d\s.,€]*"
              title="Escreve um valor acima de zero, por exemplo 250,00"
              aria-describedby={`${id}-nota`}
              className="input w-36 pr-8"
            />
            <span aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-fg-muted">
              €
            </span>
          </div>
          <button type="submit" className="btn-secondary">
            Guardar
          </button>
        </div>
        <p id={`${id}-nota`} className="mt-1.5 text-xs text-fg-muted">
          Para tirar a meta, apaga o valor e guarda.
        </p>
      </form>
    </details>
  );
}
