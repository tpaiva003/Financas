/**
 * O que tem de ser verdade numa carteira e num crédito, sejam quais forem os
 * movimentos. Casos gerados com sementes fixas.
 */

import { describe, expect, it } from "vitest";
import { buildCreditoPlano, monthsBetween } from "./credito";
import { gerador, type Gerador } from "./gerador-de-teste";
import { buildLoan } from "./loan";
import { buildPosition, buildPositionReturn, type Trade } from "./positions";
import { aplicarSplits } from "./splits";
import { movimentosNovos } from "./trades-dedup";

const dia = (g: Gerador, ano: number) =>
  `${ano}-${String(g.inteiro(1, 12)).padStart(2, "0")}-${String(g.inteiro(1, 28)).padStart(2, "0")}`;

function movimentos(g: Gerador): Trade[] {
  return Array.from({ length: g.inteiro(1, 12) }, (_, i) => {
    const kind = i === 0 ? "compra" : g.escolhe(["compra", "compra", "venda", "dividendo", "custo"] as const);
    const temUnidades = kind === "compra" || kind === "venda";
    return {
      id: `t${i}`,
      date: dia(g, 2020 + (i % 4)),
      kind,
      quantity: temUnidades ? g.inteiro(1, 5000) / 100 : null,
      amountCents: g.inteiro(1, 500_000),
    };
  });
}

/** Acrescenta a venda de tudo o que resta, como a corretora a escreve. */
function vendeTudo(trades: Trade[]): Trade[] {
  const resta = trades.reduce(
    (q, t) => q + (t.kind === "compra" ? 1 : t.kind === "venda" ? -1 : 0) * Math.round((t.quantity ?? 0) * 100),
    0,
  );
  return [...trades, { id: "fim", date: "2025-01-02", kind: "venda", quantity: resta / 100, amountCents: 123_45 }];
}

describe("posição", () => {
  it("o ganho total é o que saiu mais o que vale, menos o que entrou", () => {
    const g = gerador(11);
    for (let k = 0; k < 500; k++) {
      const p = buildPosition(movimentos(g));
      const r = buildPositionReturn(p, g.inteiro(1, 90_000), "2026-01-01");
      expect(r.totalGainCents).toBe(
        r.currentValueCents + p.proceedsCents + p.dividendsCents - p.investedCents,
      );
    }
  });

  it("vender tudo deixa zero unidades e zero custo, sem acusar venda a mais", () => {
    const g = gerador(12);
    for (let k = 0; k < 500; k++) {
      // Só compras: assim a venda do que resta é sempre legítima.
      const p = buildPosition(vendeTudo(movimentos(g).filter((t) => t.kind !== "venda")));
      expect(p).toMatchObject({ quantity: 0, costCents: 0, unitCostCents: null, oversold: false });
    }
  });

  it("um desdobramento não mexe em dinheiro nenhum", () => {
    const g = gerador(13);
    for (let k = 0; k < 500; k++) {
      const base = movimentos(g);
      const ratio = g.escolhe([2, 3, 10, 20, 0.1, 1 / 3]);
      const antes = buildPosition(base);
      const depois = buildPosition(
        aplicarSplits(base, [{ id: "s", assetId: "a", date: "2024-06-01", ratio }]),
      );
      expect(depois.quantity).toBeCloseTo(antes.quantity * ratio, 6);
      for (const campo of ["investedCents", "proceedsCents", "costCents", "realizedGainCents"] as const) {
        expect(depois[campo]).toBe(antes[campo]);
      }
    }
  });
});

describe("dedup de movimentos", () => {
  it("reimportar não acrescenta nada, e nenhuma parcela igual se perde", () => {
    const g = gerador(14);
    for (let k = 0; k < 200; k++) {
      const ficheiro = movimentos(g).flatMap((t) => (g.inteiro(0, 2) === 0 ? [t, t] : [t]));
      expect(movimentosNovos([], ficheiro).novos).toEqual(ficheiro);
      expect(movimentosNovos(g.baralha(ficheiro), ficheiro).novos).toEqual([]);
      const parte = ficheiro.slice(0, g.inteiro(0, ficheiro.length));
      expect(movimentosNovos(parte, ficheiro).novos).toHaveLength(ficheiro.length - parte.length);
    }
  });
});

describe("amortização", () => {
  it("com vários períodos acaba em zero, e os troços somam os meses todos", () => {
    const g = gerador(15);
    for (let k = 0; k < 200; k++) {
      const startDate = dia(g, 2026);
      const maturityDate = dia(g, g.inteiro(2028, 2060));
      const plano = buildCreditoPlano({
        balanceCents: g.inteiro(1_000_000, 40_000_000),
        startDate,
        maturityDate,
        periods: [
          { startsOn: "2024-01-01", kind: "fixa", ratePct: g.inteiro(0, 600) / 100 },
          { startsOn: dia(g, 2027), kind: "fixa", ratePct: g.inteiro(0, 600) / 100 },
          { startsOn: dia(g, 2029), kind: "fixa", ratePct: g.inteiro(0, 600) / 100 },
        ],
        indexanteRates: {},
      });
      expect(plano.problem).toBeNull();
      expect(plano.tramos.at(-1)!.closingBalanceCents).toBe(0);
      expect(plano.tramos.reduce((s, t) => s + t.months, 0)).toBe(
        monthsBetween(startDate, maturityDate),
      );
      for (let i = 1; i < plano.tramos.length; i++) {
        expect(plano.tramos[i]!.openingBalanceCents).toBe(plano.tramos[i - 1]!.closingBalanceCents);
      }
    }
  });

  it("de taxa única: capital mais juros é o que se paga", () => {
    const g = gerador(16);
    for (let k = 0; k < 200; k++) {
      const principalCents = g.inteiro(100_000, 30_000_000);
      const p = buildLoan({
        principalCents,
        annualRatePct: g.inteiro(0, 700) / 100,
        termMonths: g.inteiro(1, 420),
      });
      const total = principalCents + p.totalInterestCents!;
      expect(total).toBeGreaterThan(p.monthlyPaymentCents! * (p.monthsToPayOff! - 1));
      expect(total).toBeLessThanOrEqual(p.monthlyPaymentCents! * p.monthsToPayOff!);
    }
  });
});
