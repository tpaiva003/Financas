/**
 * Quanto se gastou este mês, com os últimos seis ao lado.
 *
 * Gastar mais não é perder, por isso não há aqui verde nem vermelho: a seta diz
 * para que lado foi e as barras levam o azul da marca.
 */

import Link from "next/link";
import { formatCents } from "@/lib/domain";
import type { GastoDoMes as Dados } from "@/lib/domain/gasto-do-mes";

const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];
const nomeDoMes = (ym: string) => MESES[Number(ym.slice(5, 7)) - 1] ?? ym;

export function GastoDoMes({ dados }: { dados: Dados }) {
  const { serie, totalCents, diferencaCents, ateAoDia } = dados;
  const maximo = Math.max(...serie.map((p) => p.totalCents), 1);
  // Uma barra sozinha não compara nada.
  const mostrarBarras = serie.filter((p) => p.totalCents > 0).length > 1;
  const passado = nomeDoMes(serie.at(-2)?.ym ?? "");
  const referencia = ateAoDia ? `${passado} até ao dia ${ateAoDia}` : passado;

  return (
    <section className="card p-5" aria-labelledby="gasto-do-mes">
      <div className="flex items-center justify-between gap-3">
        <h2 id="gasto-do-mes" className="eyebrow">Gasto este mês</h2>
        <Link
          href="/relatorios"
          className="-my-2 inline-flex min-h-[2.5rem] items-center text-[0.8125rem] text-marca-tinta hover:underline"
        >
          Ver análise
        </Link>
      </div>
      <p className="mt-1 font-display text-3xl font-semibold tracking-tight tnum">
        <span className="dinheiro">{formatCents(totalCents)}</span>
      </p>
      <p className="mt-1 text-[0.8125rem] leading-snug text-fg-muted">
        {diferencaCents === null ? (
          `Sem despesas em ${passado} para comparar.`
        ) : diferencaCents === 0 ? (
          `O mesmo que em ${referencia}.`
        ) : (
          <>
            <span aria-hidden>{diferencaCents > 0 ? "↑ " : "↓ "}</span>
            <span className="dinheiro text-fg">{formatCents(Math.abs(diferencaCents))}</span>{" "}
            {diferencaCents > 0 ? "a mais" : "a menos"} do que em {referencia}.
          </>
        )}
      </p>

      {mostrarBarras ? (
        <ul className="mt-5 flex items-end gap-2" aria-label="Gasto nos últimos meses">
          {serie.map((p) => {
            const atual = p.ym === dados.ym;
            return (
              <li key={p.ym} className="min-w-0 flex-1 text-center">
                <div className="flex h-20 items-end" aria-hidden>
                  <div
                    className={`w-full rounded-t ${atual ? "bg-marca" : "bg-marca/60"}`}
                    style={{ height: `${Math.max((Math.max(p.totalCents, 0) / maximo) * 100, 2)}%` }}
                  />
                </div>
                <span className={`mt-1.5 block text-xs ${atual ? "font-medium text-fg" : "text-fg-muted"}`}>
                  {p.label.slice(0, 3)}
                </span>
                <span className="sr-only">
                  <span className="dinheiro">{formatCents(p.totalCents)}</span>
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}

      {/* Duas pessoas do mesmo ambiente veem totais diferentes, e é por isto. */}
      {dados.temPessoais ? (
        <p className="mt-3 text-xs text-fg-faint">Inclui as despesas pessoais que podes ver.</p>
      ) : null}
    </section>
  );
}
