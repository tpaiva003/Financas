import { describe, expect, it } from "vitest";
import { estadoDaRecorrente, somaPorMes } from "./recorrentes-por-mes";

const HOJE = "2027-01-02";
type R = Parameters<typeof estadoDaRecorrente>[0];
const rec = (p: Partial<R> = {}): R => ({
  amountCents: 1000,
  valueType: "fixed",
  frequency: "monthly",
  nextDate: "2027-01-10",
  status: "active",
  ...p,
});

describe("somaPorMes", () => {
  it("leva cada frequência ao mês", () => {
    expect(somaPorMes([rec({ amountCents: 80000 })], HOJE).totalCents).toBe(80000);
    expect(somaPorMes([rec({ amountCents: 12000, frequency: "yearly" })], HOJE).totalCents).toBe(1000);
    // 52 semanas por ano, e não quatro por mês.
    expect(somaPorMes([rec({ amountCents: 1200, frequency: "weekly" })], HOJE).totalCents).toBe(5200);
  });

  it("separa o certo do estimado e diz quantas ficaram sem estimativa", () => {
    const s = somaPorMes(
      [
        rec({ amountCents: 50000 }),
        rec({ amountCents: 4500, valueType: "variable" }),
        rec({ amountCents: null, valueType: "variable" }),
      ],
      HOJE,
    );
    expect(s).toEqual({
      certoCents: 50000,
      estimadoCents: 4500,
      totalCents: 54500,
      semEstimativa: 1,
      contadas: 2,
    });
  });

  it("não conta as que estão em pausa nem as terminadas", () => {
    const s = somaPorMes(
      [
        rec({ status: "paused" }),
        rec({ status: "paused", endDate: HOJE }),
        rec({ endDate: "2027-01-05" }),
        rec({ status: "paused", valueType: "variable", amountCents: null }),
      ],
      HOJE,
    );
    expect(s).toMatchObject({ totalCents: 0, contadas: 0, semEstimativa: 0 });
  });

  it("arredonda no fim e as parcelas somam o total", () => {
    const anual = rec({ amountCents: 100, frequency: "yearly" });
    expect(somaPorMes(Array(12).fill(anual), HOJE).totalCents).toBe(100);
    const s = somaPorMes([anual, { ...anual, valueType: "variable" }, { ...anual, valueType: "variable" }], HOJE);
    expect(s.certoCents + s.estimadoCents).toBe(s.totalCents);
  });
});

describe("estadoDaRecorrente", () => {
  it("distingue a pausa do fim", () => {
    expect(estadoDaRecorrente(rec(), HOJE)).toBe("ativa");
    expect(estadoDaRecorrente(rec({ endDate: "2027-06-01" }), HOJE)).toBe("ativa");
    expect(estadoDaRecorrente(rec({ status: "paused" }), HOJE)).toBe("pausa");
    expect(estadoDaRecorrente(rec({ status: "paused", endDate: "2027-06-01" }), HOJE)).toBe("pausa");
    expect(estadoDaRecorrente(rec({ status: "paused", endDate: HOJE, nextDate: "2026-12-10" }), HOJE)).toBe("terminada");
  });
});
