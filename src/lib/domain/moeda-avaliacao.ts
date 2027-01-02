/**
 * A moeda de uma avaliação.
 *
 * **Uma só, do princípio ao fim: a da cotação.** Uma ação americana estuda-se em
 * dólares, porque é em dólares que se vê o preço dela na bolsa. Nada se converte
 * para euros, e a comparação entre empresas faz-se pela percentagem.
 *
 * A exceção é a empresa que apresenta contas numa moeda e cota noutra. Aí
 * convertem-se as contas, à taxa do BCE e à vista de quem avalia. Sem taxa não
 * se converte nem se preenche nada.
 *
 * Lógica pura, sem acesso a dados.
 */

import { moedasBatem, type Fundamentais } from "./fundamentais";
import { formatForeignCents } from "./fx";
import { formatCents } from "./money";

/** As que se oferecem na lista. Outra que venha da fonte vale na mesma. */
export const MOEDAS_DE_AVALIACAO: Readonly<Record<string, string>> = {
  EUR: "Euro",
  USD: "Dólar americano",
  GBP: "Libra",
  CHF: "Franco suíço",
  DKK: "Coroa dinamarquesa",
  SEK: "Coroa sueca",
  NOK: "Coroa norueguesa",
  PLN: "Zlóti",
  CAD: "Dólar canadiano",
  AUD: "Dólar australiano",
  BRL: "Real",
  JPY: "Iene",
  HKD: "Dólar de Hong Kong",
};

/** O código em maiúsculas, ou `null` se não for um código de moeda. */
export function lerMoeda(v: unknown): string | null {
  const m = typeof v === "string" ? v.trim().toUpperCase() : "";
  return /^[A-Z]{3}$/.test(m) ? m : null;
}

/**
 * Um valor da avaliação, com a moeda dela.
 *
 * Sem moeda sai só o número: um "€" por omissão era uma afirmação que ninguém fez.
 */
export function formatNaMoeda(cents: number, moeda: string | null | undefined): string {
  if (moeda === "EUR") return formatCents(cents);
  if (moeda) return formatForeignCents(cents, moeda).replace(/ ([A-Z]{3})$/, "\u00a0$1");
  return (cents / 100).toLocaleString("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** O câmbio usado para pôr as contas na moeda da cotação. */
export interface CambioDasContas {
  de: string;
  para: string;
  /** Quantas unidades de `para` vale uma de `de`. */
  taxa: number;
  /** O dia da fixação, "AAAA-MM-DD". */
  data: string;
}

/** Quanto vale uma unidade de `de` em `para`, com as duas taxas dadas por euro. */
export function taxaCruzada(dePorEuro: number, paraPorEuro: number): number | null {
  const ok = (n: number) => Number.isFinite(n) && n > 0;
  return ok(dePorEuro) && ok(paraPorEuro) ? paraPorEuro / dePorEuro : null;
}

/** O que a busca escreve no formulário, já tudo na mesma moeda. */
export interface ContasParaPreencher {
  moeda: string | null;
  precoUnidade: number | null;
  fcfBilioes: number | null;
  dividaBilioes: number | null;
  caixaBilioes: number | null;
  /** As contas estão noutra moeda e não houve taxa: ficaram por preencher. */
  semCambio: boolean;
}

export function contasNaMoedaDaCotacao(
  d: Fundamentais,
  cambio: CambioDasContas | null,
): ContasParaPreencher {
  const comum = { moeda: d.moedaCotacao, precoUnidade: d.precoUnidade };
  if (moedasBatem(d)) {
    return {
      ...comum,
      fcfBilioes: d.fcfBilioes,
      dividaBilioes: d.dividaBilioes,
      caixaBilioes: d.caixaBilioes,
      semCambio: false,
    };
  }
  // O câmbio tem de ser o destas duas moedas, e neste sentido.
  const serve = cambio !== null && cambio.de === d.moedaRelato && cambio.para === d.moedaCotacao;
  const conv = (v: number | null) =>
    v === null || !serve ? null : Number((v * cambio.taxa).toPrecision(6));
  return {
    ...comum,
    fcfBilioes: conv(d.fcfBilioes),
    dividaBilioes: conv(d.dividaBilioes),
    caixaBilioes: conv(d.caixaBilioes),
    semCambio: !serve,
  };
}
