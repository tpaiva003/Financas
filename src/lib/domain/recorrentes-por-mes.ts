/** Quanto pesa por mês o que se repete, e em que pé está cada uma. Lógica pura. */

import type { Frequency } from "./recurring";

interface Recorrente {
  amountCents?: number | null;
  valueType: "fixed" | "variable";
  frequency: Frequency;
  nextDate: string;
  endDate?: string | null;
  status: "active" | "paused";
}

export type EstadoDaRecorrente = "ativa" | "pausa" | "terminada";

/**
 * Na base só há "ativa" e "em pausa": terminar é pôr a data de fim em hoje e
 * pausar. Sem distinguir as duas, oferecia-se "Retomar" a uma que já não tem
 * nenhuma data pela frente, e não acontecia nada.
 */
export function estadoDaRecorrente(t: Recorrente, hoje: string): EstadoDaRecorrente {
  if (t.endDate && (t.nextDate > t.endDate || (t.status === "paused" && t.endDate <= hoje))) {
    return "terminada";
  }
  return t.status === "paused" ? "pausa" : "ativa";
}

const VEZES_POR_ANO: Record<Frequency, number> = { weekly: 52, monthly: 12, yearly: 1 };

export interface SomaPorMes {
  /** Valores fixos, em cêntimos por mês. */
  certoCents: number;
  /** Valores variáveis, pela estimativa que lhes deram. */
  estimadoCents: number;
  totalCents: number;
  /** Variáveis sem estimativa: existem e não estão na soma. */
  semEstimativa: number;
  /** Quantas entraram na soma. */
  contadas: number;
}

/**
 * O que se repete, por mês.
 *
 * Uma anual conta um doze avos e uma semanal 52 semanas a dividir por 12 (quatro
 * semanas por mês deixavam um mês inteiro de fora ao fim do ano). Só contam as
 * ativas. O arredondamento é no fim, para muitas anuais pequenas não perderem
 * cêntimos cada uma.
 */
export function somaPorMes(lista: readonly Recorrente[], hoje: string): SomaPorMes {
  let certoAno = 0;
  let estimadoAno = 0;
  let semEstimativa = 0;
  let contadas = 0;
  for (const t of lista) {
    if (estadoDaRecorrente(t, hoje) !== "ativa") continue;
    const ano = (t.amountCents ?? 0) * VEZES_POR_ANO[t.frequency];
    if (t.valueType === "variable") {
      if (!t.amountCents) {
        semEstimativa += 1;
        continue;
      }
      estimadoAno += ano;
    } else {
      certoAno += ano;
    }
    contadas += 1;
  }
  const certoCents = Math.round(certoAno / 12);
  const totalCents = Math.round((certoAno + estimadoAno) / 12);
  // O estimado é o que falta para o total: as duas parcelas somam sempre certo.
  return { certoCents, estimadoCents: totalCents - certoCents, totalCents, semEstimativa, contadas };
}
