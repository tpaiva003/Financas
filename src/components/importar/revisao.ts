/**
 * O que os passos da importação dizem por palavras: que colunas se leram e o
 * que vai entrar. Só conta e descreve, não decide o que se grava.
 */

import { isForeign, toEurCents } from "@/lib/domain";
import type { ImportPreviewRow } from "@/lib/import/types";
import type { BrokerFilePreview } from "@/lib/services/broker-import";

export interface ColunaLida {
  campo: string;
  coluna: string;
}

type Mapa = Record<string, number | boolean> | null;

function lidas(mapa: Mapa, cabecalho: string[], campos: [string, string][]): ColunaLida[] {
  return campos.flatMap(([chave, campo]) => {
    const i = mapa?.[chave];
    if (typeof i !== "number" || i < 0) return [];
    return [{ campo, coluna: cabecalho[i]?.trim() || `Coluna ${i + 1}` }];
  });
}

export const colunasDoExtrato = (mapa: Mapa, cabecalho: string[]) =>
  lidas(mapa, cabecalho, [
    ["dateCol", "Data"],
    ["descriptionCol", "Descrição"],
    ["amountCol", "Valor"],
    ["debitCol", "Débito (gastos)"],
    ["creditCol", "Crédito (entradas)"],
  ]);

export const colunasDaCorretora = (mapa: Mapa, cabecalho: string[]) =>
  lidas(mapa, cabecalho, [
    ["dateCol", "Data"],
    ["nameCol", "Ativo"],
    ["quantityCol", "Quantidade"],
    ["priceCol", "Preço por unidade"],
    ["unitPriceCol", "Preço por unidade"],
    ["amountCol", "Valor da operação"],
    ["marketValueCol", "Valor"],
    ["unitCostCol", "Preço de compra"],
    ["currencyCol", "Moeda"],
    ["fxRateCol", "Taxa de câmbio"],
    ["kindCol", "Compra ou venda"],
  ]);

/** Do movimento mais antigo ao mais recente. */
export function periodo(linhas: Pick<ImportPreviewRow, "transactionDate">[]) {
  const datas = linhas.map((l) => l.transactionDate).sort();
  return datas.length > 0 ? { de: datas[0]!, ate: datas[datas.length - 1]! } : null;
}

/** "2026-03-09" passa a "09/03/2026", sem passar por fuso nenhum. */
export function dataPt(iso: string): string {
  const [a, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}

type Movimento = BrokerFilePreview["groups"][number]["trades"][number];

/** Em euros, ou o motivo por que a gravação o deixa de fora. */
export function valorDoMovimento(t: Movimento): number | "sem-cambio" | "sem-valor" {
  const bruto = t.amountCents ?? Math.round(t.quantity * (t.unitPriceCents ?? 0));
  if (bruto <= 0) return "sem-valor";
  if (!isForeign(t.currency)) return bruto;
  const euros = t.fxRate ? toEurCents(bruto, t.fxRate) : null;
  return euros !== null && euros > 0 ? euros : "sem-cambio";
}

/**
 * O que vai mesmo entrar dos ficheiros escolhidos.
 *
 * Um movimento sem câmbio está na lista mas não se grava: contá-lo no botão era
 * prometer 14 e gravar 12.
 */
export function resumoDaCorretora(
  ficheiros: Pick<BrokerFilePreview, "groups" | "holdings" | "duplicates">[],
) {
  const r = {
    movimentos: 0,
    posicoes: 0,
    compradoCents: 0,
    vendidoCents: 0,
    semCambio: 0,
    semValor: 0,
    repetidos: 0,
    investimentos: 0,
    novos: 0,
  };
  const nomes = new Map<string, boolean>();
  for (const f of ficheiros) {
    r.repetidos += f.duplicates;
    r.posicoes += f.holdings.filter((h) => h.name && h.quantity).length;
    for (const g of f.groups) {
      for (const t of g.trades) {
        const valor = valorDoMovimento(t);
        if (valor === "sem-cambio") r.semCambio += 1;
        else if (valor === "sem-valor") r.semValor += 1;
        else {
          r.movimentos += 1;
          if (t.kind === "compra") r.compradoCents += valor;
          if (t.kind === "venda") r.vendidoCents += valor;
          nomes.set(g.name.trim().toLowerCase(), g.existingAssetId === null);
        }
      }
    }
  }
  r.investimentos = nomes.size;
  r.novos = [...nomes.values()].filter(Boolean).length;
  return r;
}
