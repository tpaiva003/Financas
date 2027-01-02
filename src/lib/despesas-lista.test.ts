import { describe, expect, it } from "vitest";
import type { Expense } from "@/lib/domain";
import {
  SEM_FILTROS,
  agruparPorMes,
  esteMes,
  foraDoTotal,
  lerFiltros,
  moradaDaLista,
  passaNosFiltros,
  quantosFiltros,
  quantosMeses,
  resumir,
} from "./despesas-lista";

const despesa = (transactionDate: string, amountCents: number, resto: Partial<Expense> = {}): Expense => ({
  id: `${transactionDate}-${amountCents}`,
  uid: "",
  description: "x",
  amountCents,
  currency: "EUR",
  transactionDate,
  payerId: "a",
  ownerId: "a",
  kind: "shared",
  split: { type: "EQUAL" },
  origin: "manual",
  status: "confirmed",
  createdBy: null,
  createdAt: "",
  updatedAt: "",
  ...resto,
});

describe("o endereço da lista", () => {
  it("o que se escreve é o que se lê", () => {
    const f = { ...SEM_FILTROS, q: "pão & leite", from: "2026-02-01", liquidadas: "nao" as const };
    const p = Object.fromEntries(new URL(moradaDaLista(f), "http://x").searchParams);
    expect(lerFiltros(p)).toEqual(f);
    expect(moradaDaLista(SEM_FILTROS)).toBe("/despesas");
  });

  it("ignora o que não reconhece, incluindo o antigo liquidadas=1", () => {
    expect(lerFiltros({ kind: "outra", from: "ontem", liquidadas: "1", q: ["a", "b"] })).toEqual({
      ...SEM_FILTROS,
      q: "a",
    });
  });

  it("um período conta como um filtro, e não como dois", () => {
    expect(quantosFiltros({ ...SEM_FILTROS, from: "2026-01-01", to: "2026-01-31", kind: "shared" })).toBe(2);
  });

  it("este mês acaba no último dia dele, também em fevereiro e em dezembro", () => {
    expect(esteMes("2028-02-10")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(esteMes("2026-12-31")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
  });
});

describe("por liquidar", () => {
  const f = { ...SEM_FILTROS, liquidadas: "nao" as const };
  it("fica o que o saldo ainda conta, e mais nada", () => {
    expect(passaNosFiltros(despesa("2026-01-01", 1), f)).toBe(true);
    expect(passaNosFiltros(despesa("2026-01-01", 1, { settledAt: "2026-02-01" }), f)).toBe(false);
    expect(passaNosFiltros(despesa("2026-01-01", 1, { kind: "personal" }), f)).toBe(false);
    expect(passaNosFiltros(despesa("2026-01-01", 1, { approvalStatus: "pending" }), f)).toBe(false);
  });
});

describe("agrupar e somar", () => {
  const lista = [
    despesa("2026-01-31", 1000),
    despesa("2026-03-02", 500),
    despesa("2026-03-15", 250),
    despesa("2026-03-15", 9999, { approvalStatus: "rejected" }),
    despesa("2026-03-15", -150),
    despesa("2026-03-01", 70, { status: "pending" }),
  ];

  it("por mês e por dia, do mais recente para o mais antigo", () => {
    const meses = agruparPorMes(lista);
    expect(meses.map((m) => m.mes)).toEqual(["2026-03", "2026-01"]);
    expect(meses[0]!.dias.map((d) => d.dia)).toEqual(["2026-03-15", "2026-03-02", "2026-03-01"]);
  });

  it("o total não leva rejeitadas nem por confirmar, e diz quantas ficaram de fora", () => {
    expect(agruparPorMes(lista)[0]).toMatchObject({ totalCents: 600, quantas: 5, foraDoTotal: 2 });
    expect(foraDoTotal(lista)).toBe("1 por confirmar e 1 rejeitada");
    expect(foraDoTotal([despesa("2026-01-01", 1)])).toBe("");
  });

  it("os totais dos meses somam o total da lista", () => {
    const soma = agruparPorMes(lista).reduce((s, m) => s + m.totalCents, 0);
    expect(soma).toBe(resumir(lista).totalCents);
  });
});

describe("quantos meses se desenham", () => {
  const meses = (quantas: number[]) =>
    agruparPorMes(
      quantas.flatMap((n, i) =>
        Array.from({ length: n }, () => despesa(`${2026 - i}-01-01`, 1)),
      ),
    );

  it("os pedidos, quando já há que ler", () => {
    expect(quantosMeses(meses([30, 30, 30, 30]), 2)).toBe(2);
    expect(quantosMeses(meses([30, 30, 30, 30]), 3)).toBe(3);
  });

  it("continua enquanto houver poucas linhas, e nunca passa do que existe", () => {
    expect(quantosMeses(meses([1, 1, 1, 50, 50]), 2)).toBe(4);
    expect(quantosMeses(meses([1, 1]), 9)).toBe(2);
  });
});
