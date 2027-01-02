import { describe, expect, it } from "vitest";
import { anosPorExtenso, pct, pctComSinal } from "./formato";

describe("anosPorExtenso", () => {
  it("não escreve casas que não dizem nada", () => {
    expect(anosPorExtenso(6)).toBe("6 anos");
    expect(anosPorExtenso(6.04)).toBe("6 anos");
    expect(anosPorExtenso(1)).toBe("1 ano");
  });
  it("usa vírgula quando há casa decimal", () => {
    expect(anosPorExtenso(6.5)).toBe("6,5 anos");
    expect(anosPorExtenso(12.34)).toBe("12,3 anos");
  });
  it("abaixo de um ano fala em meses", () => {
    expect(anosPorExtenso(0.25)).toBe("3 meses");
    expect(anosPorExtenso(0.01)).toBe("1 mês");
    expect(anosPorExtenso(0.99)).toBe("1 ano");
    expect(anosPorExtenso(0)).toBe("agora");
  });
});

describe("percentagens", () => {
  it("guarda as casas que contam e tira os zeros", () => {
    expect(pct(3.35)).toBe("3,35%");
    expect(pct(2.6)).toBe("2,6%");
    expect(pct(4)).toBe("4%");
    expect(pct(10)).toBe("10%");
  });
  it("a variação leva sempre sinal", () => {
    expect(pctComSinal(7.25)).toBe("+7,3%");
    expect(pctComSinal(-1)).toBe("-1,0%");
  });
});
