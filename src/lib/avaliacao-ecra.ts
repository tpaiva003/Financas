/**
 * O que o ecrã da avaliação diz em voz alta, a partir da conta já feita.
 *
 * A conta (`avaliarCenarios`) devolve o preço de compra, que já traz a margem
 * de segurança descontada. Quem lê pergunta primeiro outra coisa: quanto vale?
 * Os dois números são mostrados com nomes diferentes porque "vale 492 e custa
 * 410" e "só compro abaixo de 344" são ambos verdade ao mesmo tempo.
 */

import type { AvaliacaoPonderada } from "@/lib/domain";

export type Veredicto =
  /** Já custa menos do que o preço de compra. */
  | "dentro"
  /** Custa menos do que vale, mas a margem pedida não cabe. */
  | "sem-folga"
  /** Custa mais do que vale. */
  | "cara"
  /** Não há cotação com que comparar. */
  | "sem-preco"
  /** A dívida come o valor todo: não há preço justo. */
  | "sem-valor";

export interface ResumoAvaliacao {
  /** O valor por ação pesado pelas probabilidades, sem margem. */
  justoCents: number;
  menorCents: number;
  maiorCents: number;
  /** Quanto o preço justo está acima (+) ou abaixo (−) da cotação. */
  diferencaPct: number | null;
  /** Quanto a cotação tem de descer até ao preço de compra. `null` se já lá está. */
  faltaDescerPct: number | null;
  veredicto: Veredicto;
}

export function resumirAvaliacao(
  a: AvaliacaoPonderada,
  precoCents: number | null,
): ResumoAvaliacao {
  const valores = a.cenarios.map((c) => c.valorPorAcaoCents);
  const justoCents = Math.round(
    a.cenarios.reduce((s, c) => s + c.valorPorAcaoCents * (c.probabilidadePct / 100), 0),
  );
  const semPreco = precoCents === null || precoCents <= 0;
  const diferencaPct = semPreco
    ? null
    : Math.round(((justoCents - precoCents) / precoCents) * 1000) / 10;

  let veredicto: Veredicto;
  if (justoCents <= 0) veredicto = "sem-valor";
  else if (semPreco || a.atrativo === null) veredicto = "sem-preco";
  else if (a.atrativo) veredicto = "dentro";
  else veredicto = justoCents > precoCents ? "sem-folga" : "cara";

  return {
    justoCents,
    menorCents: Math.min(...valores),
    maiorCents: Math.max(...valores),
    diferencaPct,
    faltaDescerPct:
      a.upsidePonderadoPct !== null && a.upsidePonderadoPct < 0
        ? Math.abs(a.upsidePonderadoPct)
        : null,
    veredicto,
  };
}

/** Um número escrito à portuguesa ("7,5"). `NaN` quando não se lê. */
export function lerNumero(v: string): number {
  const t = v.trim().replace(",", ".");
  return t === "" ? Number.NaN : Number(t);
}

/** 16.1 → "16,1%". */
export function pctTxt(v: number): string {
  return `${String(Math.round(v * 10) / 10).replace(".", ",").replace("-", "−")}%`;
}
