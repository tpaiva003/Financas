/**
 * As contas que o formulário de despesa mostra antes de gravar. Lógica pura.
 */

import { quotasDaDespesa, type Expense, type Split } from "@/lib/domain";

/**
 * Cêntimos como se escrevem num campo: "60,10".
 *
 * Passar por `toString()` comia o zero do fim, e "60,1" num campo de dinheiro
 * faz duvidar se falta um algarismo.
 */
export function centsParaCampo(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

/** Troca entre despesa e rendimento, no texto: o teclado do iPhone não tem "−". */
export function trocarSinal(texto: string): string {
  const t = texto.trim();
  return /^[-−]/.test(t) ? t.slice(1).trimStart() : `-${t.replace(/^\+/, "")}`;
}

export type ModoDeDividir = "EQUAL" | "PERCENT" | "SOLE" | "KEEP";

export interface Participante {
  id: string;
  name: string;
  /** Desde quando divide despesas. Ver `participatesFrom` em `domain/balance.ts`. */
  desde?: string | null;
}

/**
 * Quanto cabe a cada pessoa, tal como o saldo o vai cobrar.
 *
 * A divisão é a mesma que a ação grava (`buildSplit`) e as quotas saem da mesma
 * função do saldo. Com contas próprias, os cêntimos do arredondamento calhavam
 * a uma pessoa no ecrã e a outra no saldo.
 */
export function partesPrevistas(d: {
  amountCents: number;
  modo: ModoDeDividir;
  percentA: number;
  soleId: string;
  payerId: string;
  data: string;
  membros: Participante[];
  /** A que está gravada, para o modo "KEEP". */
  gravada?: Split;
}): Record<string, number> {
  const ids = d.membros.map((m) => m.id);
  if (ids.length === 0) return {};
  let split: Split = { type: "EQUAL" };
  if (d.modo === "KEEP" && d.gravada) {
    split = d.gravada;
  } else if (d.modo === "SOLE" && ids.includes(d.soleId)) {
    split = { type: "PERCENT", weights: Object.fromEntries(ids.map((id) => [id, id === d.soleId ? 100 : 0])) };
  } else if (d.modo === "PERCENT" && ids.length === 2) {
    split = { type: "PERCENT", weights: { [ids[0]!]: d.percentA, [ids[1]!]: 100 - d.percentA } };
  }
  const despesa: Expense = {
    id: "",
    uid: "",
    description: "",
    amountCents: d.amountCents,
    currency: "EUR",
    transactionDate: d.data,
    payerId: d.payerId,
    ownerId: d.payerId,
    kind: "shared",
    split,
    origin: "manual",
    status: "confirmed",
    createdBy: null,
    createdAt: "",
    updatedAt: "",
  };
  return quotasDaDespesa(
    despesa,
    ids,
    Object.fromEntries(d.membros.map((m) => [m.id, m.desde ?? null])),
  );
}

/**
 * A divisão gravada não tem campo no formulário?
 *
 * Quotas, valores certos, percentagens que não sejam entre as duas pessoas de
 * agora (inclui quem já saiu). Nesses casos oferece-se mantê-la tal como está.
 */
export function divisaoSemCampo(split: Split, ids: string[]): boolean {
  if (split.type === "EQUAL") return false;
  if (split.type !== "PERCENT") return true;
  const pesos = Object.entries(split.weights ?? {}).filter(([, v]) => v !== 0);
  if (pesos.some(([id]) => !ids.includes(id))) return true;
  const soDeUma = pesos.length === 1 && pesos[0]![1] === 100;
  return !soDeUma && ids.length !== 2;
}
