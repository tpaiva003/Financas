import { describe, expect, it } from "vitest";
import { parseMoneyToCents } from "./money-input";
import { centsParaCampo, divisaoSemCampo, partesPrevistas, trocarSinal } from "./despesa-formulario";

describe("o valor no campo", () => {
  it("traz sempre duas casas", () => {
    expect(centsParaCampo(6010)).toBe("60,10");
    expect(centsParaCampo(6000)).toBe("60,00");
    expect(centsParaCampo(-5)).toBe("-0,05");
  });

  it("gravar sem mexer não muda o valor, nem nos milhares", () => {
    for (const c of [1, 6010, 150000, 123456789, -150000]) {
      expect(parseMoneyToCents(centsParaCampo(c))).toBe(c);
    }
  });

  it("trocar o sinal vai e volta", () => {
    expect(trocarSinal("60,10")).toBe("-60,10");
    expect(trocarSinal("-60,10")).toBe("60,10");
    expect(trocarSinal("")).toBe("-");
  });
});

describe("quanto cabe a cada pessoa", () => {
  const base = {
    amountCents: 1001,
    modo: "EQUAL" as const,
    percentA: 50,
    soleId: "b",
    payerId: "a",
    data: "2026-03-10",
    membros: [
      { id: "a", name: "A" },
      { id: "b", name: "B" },
    ],
  };

  it("a soma é sempre o valor, ao cêntimo", () => {
    for (const modo of ["EQUAL", "PERCENT", "SOLE"] as const) {
      const p = partesPrevistas({ ...base, modo, percentA: 35 });
      expect(Object.values(p).reduce((s, v) => s + v, 0)).toBe(1001);
    }
  });

  it("só de uma pessoa fica toda com ela", () => {
    expect(partesPrevistas({ ...base, modo: "SOLE" })).toEqual({ a: 0, b: 1001 });
  });

  it("quem ainda não dividia nessa data não leva parte", () => {
    const membros = [...base.membros, { id: "c", name: "C", desde: "2026-04-01" }];
    expect(partesPrevistas({ ...base, amountCents: 1000, membros })).toEqual({ a: 500, b: 500 });
  });
});

describe("a divisão que o formulário não sabe escrever", () => {
  it("só as que têm campo se editam; as outras mantêm-se", () => {
    const dois = ["a", "b"];
    const tres = ["a", "b", "c"];
    const pct = (weights: Record<string, number>) => ({ type: "PERCENT" as const, weights });
    expect(divisaoSemCampo({ type: "EQUAL" }, tres)).toBe(false);
    expect(divisaoSemCampo(pct({ a: 30, b: 70 }), dois)).toBe(false);
    expect(divisaoSemCampo(pct({ a: 0, b: 100, c: 0 }), tres)).toBe(false);
    expect(divisaoSemCampo(pct({ a: 20, b: 30, c: 50 }), tres)).toBe(true);
    // A terceira pessoa já saiu: escrever 20/80 era tirar-lhe a parte dela.
    expect(divisaoSemCampo(pct({ a: 20, b: 30, c: 50 }), dois)).toBe(true);
    expect(divisaoSemCampo({ type: "SHARES", weights: { a: 1, b: 2 } }, dois)).toBe(true);
  });
});
