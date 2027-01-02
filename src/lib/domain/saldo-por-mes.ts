/**
 * O saldo de uma pessoa, partido pelos meses que o fizeram.
 *
 * A lista corrida de movimentos dizia o que tinha acontecido e não dizia o que
 * cada coisa fez ao saldo: para o confirmar era preciso refazer as divisões à
 * mão. Aqui cada linha traz o efeito dela, cada mês o seu subtotal, e **a soma
 * dos subtotais é o saldo**, ao cêntimo.
 */

import type { BalanceContribution } from "./balance";
import type { UserId } from "./types";

export interface MovimentoComEfeito extends BalanceContribution {
  /** Quanto mexeu no saldo da pessoa: positivo é a favor dela. */
  efeitoCents: number;
}

export interface MesDoSaldo {
  /** "AAAA-MM" */
  ym: string;
  subtotalCents: number;
  movimentos: MovimentoComEfeito[];
}

/** Do mês mais recente para o mais antigo, e dentro de cada mês também. */
export function saldoPorMes(contributions: BalanceContribution[], pessoa: UserId): MesDoSaldo[] {
  const meses = new Map<string, MesDoSaldo>();
  for (const c of contributions) {
    const ym = c.date.slice(0, 7);
    let mes = meses.get(ym);
    if (!mes) {
      mes = { ym, subtotalCents: 0, movimentos: [] };
      meses.set(ym, mes);
    }
    // Quem não aparece num movimento não é mexido por ele, mas a linha fica:
    // escondê-la era dizer que aquela despesa não conta para o saldo.
    const efeitoCents = c.deltas[pessoa] ?? 0;
    mes.subtotalCents += efeitoCents;
    mes.movimentos.push({ ...c, efeitoCents });
  }
  const lista = [...meses.values()].sort((a, b) => b.ym.localeCompare(a.ym));
  for (const m of lista) m.movimentos.sort((a, b) => b.date.localeCompare(a.date));
  return lista;
}
