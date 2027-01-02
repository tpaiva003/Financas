import { describe, expect, it } from "vitest";
import { computeBalance } from "./balance";
import { saldoPorMes } from "./saldo-por-mes";
import type { Expense, Settlement } from "./types";

function despesa(id: string, data: string, cents: number, payerId: string, extra = {}): Expense {
  return {
    id,
    description: id,
    amountCents: cents,
    currency: "EUR",
    transactionDate: data,
    payerId,
    kind: "shared",
    split: { type: "EQUAL" },
    origin: "manual",
    status: "confirmed",
    ownerId: payerId,
    visibleToPartner: false,
    ...extra,
  } as unknown as Expense;
}

const acerto = {
  id: "s1",
  fromUserId: "b",
  toUserId: "a",
  amountCents: 1000,
  currency: "EUR",
  date: "2026-08-02",
  createdBy: "b",
  createdAt: "2026-08-02T10:00:00Z",
} as Settlement;

const users = ["a", "b", "c"];
const { netByUser, contributions } = computeBalance({
  users,
  expenses: [
    despesa("velha", "2025-12-31", 1000, "a"),
    despesa("cinema", "2026-07-03", 1001, "b"),
    despesa("luz", "2026-08-01", 4999, "a"),
    despesa("devolucao", "2026-08-20", -700, "c"),
    despesa("so-deles", "2026-08-21", 600, "a", {
      split: { type: "PERCENT", weights: { a: 50, b: 50 } },
    }),
  ],
  settlements: [acerto],
});

describe("saldoPorMes", () => {
  it("a soma dos subtotais é o saldo de cada pessoa, ao cêntimo", () => {
    for (const u of users) {
      const meses = saldoPorMes(contributions, u);
      expect(meses.reduce((s, m) => s + m.subtotalCents, 0)).toBe(netByUser[u]);
    }
  });

  it("cada subtotal é a soma das linhas que tem por baixo", () => {
    for (const m of saldoPorMes(contributions, "b")) {
      expect(m.movimentos.reduce((s, x) => s + x.efeitoCents, 0)).toBe(m.subtotalCents);
    }
  });

  it("vai do mais recente para o mais antigo, e separa os anos", () => {
    const meses = saldoPorMes(contributions, "a");
    expect(meses.map((m) => m.ym)).toEqual(["2026-08", "2026-07", "2025-12"]);
    expect(meses[0]!.movimentos.map((m) => m.id)).toEqual(["so-deles", "devolucao", "s1", "luz"]);
  });

  it("não esconde o que não mexeu no saldo da pessoa", () => {
    const linha = saldoPorMes(contributions, "c")[0]!.movimentos.find((m) => m.id === "so-deles");
    expect(linha?.efeitoCents).toBe(0);
  });
});
