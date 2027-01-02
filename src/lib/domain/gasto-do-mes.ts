/**
 * Quanto se gastou este mês, e se vai acima ou abaixo do mês passado.
 *
 * O mês é o do calendário. O `buildMonthComparison` dos relatórios parte do
 * último mês **com despesas**, que serve para analisar e não serve aqui: a 1 de
 * setembro, "Gasto este mês" mostrava agosto.
 *
 * Recebe só despesas que quem vê pode ver; a privacidade das pessoais decide-se
 * na leitura, e não aqui.
 */

import { daysInMonth } from "./averages";
import { monthLabel, previousMonth, type MonthPoint } from "./reports";
import type { Expense } from "./types";

export interface GastoDoMes {
  ym: string;
  totalCents: number;
  /** O mês passado, só até ao mesmo dia. `null` se não teve despesa nenhuma. */
  anteriorCents: number | null;
  /** Este mês menos o passado, os dois contados até ao mesmo dia. */
  diferencaCents: number | null;
  /** Até que dia se comparou. `null` quando o mês já está no último dia. */
  ateAoDia: number | null;
  temPessoais: boolean;
  /** Os últimos meses, o atual no fim. Um mês sem despesas vale zero. */
  serie: MonthPoint[];
}

/** As mesmas que entram nos relatórios, para os dois ecrãs darem o mesmo total. */
function conta(e: Expense): boolean {
  return (
    e.status === "confirmed" &&
    !e.deletedAt &&
    e.approvalStatus !== "pending" &&
    e.approvalStatus !== "rejected"
  );
}

export function gastoDoMes(expenses: Expense[], hoje: string, meses = 6): GastoDoMes {
  const ym = hoje.slice(0, 7);
  const dia = Number(hoje.slice(8, 10));
  const ateAoDia = dia < daysInMonth(ym) ? dia : null;
  const anterior = previousMonth(ym);

  const totais = new Map<string, number>();
  const ateAoCorte = new Map<string, number>();
  let temPessoais = false;
  for (const e of expenses) {
    if (!conta(e)) continue;
    const m = e.transactionDate.slice(0, 7);
    totais.set(m, (totais.get(m) ?? 0) + e.amountCents);
    if (ateAoDia === null || Number(e.transactionDate.slice(8, 10)) <= ateAoDia) {
      ateAoCorte.set(m, (ateAoCorte.get(m) ?? 0) + e.amountCents);
    }
    if (m === ym && e.kind === "personal") temPessoais = true;
  }

  const serie: MonthPoint[] = [];
  for (let m = ym, i = 0; i < meses; i++, m = previousMonth(m)) {
    serie.unshift({ ym: m, label: monthLabel(m), totalCents: totais.get(m) ?? 0 });
  }

  const anteriorCents = totais.has(anterior) ? (ateAoCorte.get(anterior) ?? 0) : null;
  return {
    ym,
    totalCents: totais.get(ym) ?? 0,
    anteriorCents,
    diferencaCents: anteriorCents === null ? null : (ateAoCorte.get(ym) ?? 0) - anteriorCents,
    ateAoDia,
    temPessoais,
    serie,
  };
}
