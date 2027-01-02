import { describe, expect, it } from "vitest";
import { diaPorExtenso, nomeDoMes } from "./datas-por-extenso";

describe("datas por extenso", () => {
  it("escreve o mês com o ano", () => {
    expect(nomeDoMes("2026-12")).toBe("dezembro de 2026");
  });

  it("só diz o ano quando não é o de hoje", () => {
    expect(diaPorExtenso("2027-01-05", "2027-01-02")).toBe("5 de janeiro");
    expect(diaPorExtenso("2026-12-31", "2027-01-02")).toBe("31 de dezembro de 2026");
  });

  it("não recua um dia em quem está a oeste de Greenwich", () => {
    const antes = process.env.TZ;
    process.env.TZ = "America/New_York";
    try {
      expect(nomeDoMes("2026-12")).toBe("dezembro de 2026");
      expect(diaPorExtenso("2027-01-01", "2027-01-02")).toBe("1 de janeiro");
    } finally {
      if (antes === undefined) delete process.env.TZ;
      else process.env.TZ = antes;
    }
  });
});
