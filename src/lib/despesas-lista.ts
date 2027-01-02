/**
 * O que a lista de despesas mostra, e como o endereço o diz.
 *
 * Lógica pura: a página lê o endereço com `lerFiltros`, e quem muda um filtro
 * escreve-o com `moradaDaLista`. As duas pontas no mesmo sítio, para nunca
 * haver um filtro que se escreve e não se lê.
 */

import { addDays, countsTowardsBalance, type Expense } from "@/lib/domain";
import { quantos } from "@/lib/texto";

export interface Filtros {
  q: string;
  categoryId: string;
  payerId: string;
  kind: "" | "shared" | "personal";
  from: string;
  to: string;
  /** "nao" = ainda por liquidar, "so" = só as já liquidadas. */
  liquidadas: "" | "nao" | "so";
  /** Recorrentes de valor variável à espera de confirmação. */
  status: "" | "pending";
}

export const SEM_FILTROS: Filtros = {
  q: "",
  categoryId: "",
  payerId: "",
  kind: "",
  from: "",
  to: "",
  liquidadas: "",
  status: "",
};

const DIA = /^\d{4}-\d{2}-\d{2}$/;

/** O endereço é texto de fora: o que não se reconhece é como se lá não estivesse. */
export function lerFiltros(p: Record<string, string | string[] | undefined>): Filtros {
  const um = (k: string) => {
    const v = p[k];
    return (Array.isArray(v) ? v[0] : v) ?? "";
  };
  const dia = (k: string) => (DIA.test(um(k)) ? um(k) : "");
  const kind = um("kind");
  const liquidadas = um("liquidadas");
  return {
    q: um("q"),
    categoryId: um("categoryId"),
    payerId: um("payerId"),
    kind: kind === "shared" || kind === "personal" ? kind : "",
    from: dia("from"),
    to: dia("to"),
    liquidadas: liquidadas === "nao" || liquidadas === "so" ? liquidadas : "",
    status: um("status") === "pending" ? "pending" : "",
  };
}

export function moradaDaLista(f: Filtros, extra: Record<string, string> = {}): string {
  const p = new URLSearchParams(
    Object.entries({ ...f, ...extra }).filter(([, v]) => v) as [string, string][],
  );
  const qs = p.toString();
  return qs ? `/despesas?${qs}` : "/despesas";
}

/** Quantos filtros estão a cortar a lista. "De" e "Até" são um período, um só. */
export function quantosFiltros(f: Filtros): number {
  const { from, to, ...resto } = f;
  return Object.values(resto).filter(Boolean).length + (from || to ? 1 : 0);
}

/** O primeiro e o último dia do mês em que calha `hoje`. */
export function esteMes(hoje: string): { from: string; to: string } {
  const [ano, mes] = hoje.split("-").map(Number) as [number, number];
  const seguinte = mes === 12 ? `${ano + 1}-01-01` : `${ano}-${String(mes + 1).padStart(2, "0")}-01`;
  return { from: `${hoje.slice(0, 7)}-01`, to: addDays(seguinte, -1) };
}

/** Os filtros que a base de dados não faz. */
export function passaNosFiltros(e: Expense, f: Filtros): boolean {
  if (f.status === "pending" && e.status !== "pending") return false;
  // Uma pessoal nunca se liquida: não está "por liquidar", está fora disso.
  if (f.liquidadas === "nao" && (e.settledAt || !countsTowardsBalance(e))) return false;
  if (f.liquidadas === "so" && !e.settledAt) return false;
  return true;
}

/**
 * Já é uma despesa, ou ainda espera por alguém?
 *
 * Uma rejeitada, ou por aprovar, ou por confirmar, aparece na lista e não entra
 * no saldo nem na análise. Somá-la aqui dava um total que mais nenhum ecrã
 * confirma.
 */
export function somaNoTotal(e: Expense): boolean {
  return (
    e.status === "confirmed" && e.approvalStatus !== "pending" && e.approvalStatus !== "rejected"
  );
}

/** "1 por confirmar e 2 por aprovar": o que está na lista e não se somou. */
export function foraDoTotal(despesas: Expense[]): string {
  const de = (f: (e: Expense) => boolean) => despesas.filter((e) => !somaNoTotal(e) && f(e)).length;
  const rejeitadas = de((e) => e.approvalStatus === "rejected");
  const porAprovar = de((e) => e.approvalStatus === "pending");
  const porConfirmar = de((e) => !e.approvalStatus);
  const partes = [
    porAprovar ? `${porAprovar} por aprovar` : "",
    porConfirmar ? `${porConfirmar} por confirmar` : "",
    rejeitadas ? quantos(rejeitadas, "rejeitada") : "",
  ].filter(Boolean);
  return partes.length > 1 ? `${partes.slice(0, -1).join(", ")} e ${partes.at(-1)}` : (partes[0] ?? "");
}

export interface Resumo {
  totalCents: number;
  quantas: number;
  /** As que estão na lista e não entram no total. */
  foraDoTotal: number;
}

export function resumir(despesas: Expense[]): Resumo {
  const contam = despesas.filter(somaNoTotal);
  return {
    totalCents: contam.reduce((s, e) => s + e.amountCents, 0),
    quantas: despesas.length,
    foraDoTotal: despesas.length - contam.length,
  };
}

export interface Mes extends Resumo {
  /** "AAAA-MM" */
  mes: string;
  dias: { dia: string; despesas: Expense[] }[];
}

/** Da mais recente para a mais antiga, por mês e por dia dentro do mês. */
export function agruparPorMes(despesas: Expense[]): Mes[] {
  const ordenadas = [...despesas].sort((a, b) =>
    a.transactionDate !== b.transactionDate
      ? a.transactionDate < b.transactionDate ? 1 : -1
      : (b.createdAt ?? "").localeCompare(a.createdAt ?? ""),
  );
  const meses = new Map<string, Map<string, Expense[]>>();
  for (const e of ordenadas) {
    const mes = e.transactionDate.slice(0, 7);
    const dias = meses.get(mes) ?? new Map<string, Expense[]>();
    meses.set(mes, dias);
    const doDia = dias.get(e.transactionDate);
    if (doDia) doDia.push(e);
    else dias.set(e.transactionDate, [e]);
  }
  return [...meses].map(([mes, dias]) => ({
    mes,
    ...resumir([...dias.values()].flat()),
    dias: [...dias].map(([dia, d]) => ({ dia, despesas: d })),
  }));
}

/**
 * Quantos meses se desenham.
 *
 * Meses inteiros, para o total do mês bater certo com as linhas por baixo. Os
 * pedidos são o mínimo: numa procura com um resultado por mês, dois meses eram
 * duas linhas e um botão, e por isso continua-se até haver o que ler.
 */
export function quantosMeses(meses: Mes[], pedidos: number, linhas = 40): number {
  let n = 0;
  let vistas = 0;
  while (n < meses.length && (n < pedidos || vistas < linhas)) vistas += meses[n++]!.quantas;
  return n;
}

/** Onde se gasta mais, do que está na lista. */
export function porCategoria(despesas: Expense[]): { categoryId: string; totalCents: number }[] {
  const t = new Map<string, number>();
  for (const e of despesas.filter(somaNoTotal)) {
    const id = e.categoryId ?? "";
    t.set(id, (t.get(id) ?? 0) + e.amountCents);
  }
  return [...t]
    .map(([categoryId, totalCents]) => ({ categoryId, totalCents }))
    .sort((a, b) => b.totalCents - a.totalCents);
}
