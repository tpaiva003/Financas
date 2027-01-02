import { describe, expect, it } from "vitest";
import { conclusaoDaPlataforma } from "./resumo-da-plataforma";

describe("conclusão da consola", () => {
  it("diz quantos ambientes mexeram e que nada falhou", () => {
    expect(conclusaoDaPlataforma({ ativos: 2, ambientes: 5, leiturasFalhadas: 0 })).toBe(
      "2 de 5 ambientes com movimento nos últimos 30 dias. Todas as leituras correram bem.",
    );
  });

  it("uma leitura falhada não passa por zero", () => {
    const f = conclusaoDaPlataforma({ ativos: null, ambientes: null, leiturasFalhadas: 1 });
    expect(f).toContain("Não consegui saber");
    expect(f).toContain("1 leitura falhou.");
    expect(f).not.toContain("0");
  });

  it("zero é zero, dito por palavras", () => {
    expect(conclusaoDaPlataforma({ ativos: 0, ambientes: 3, leiturasFalhadas: 2 })).toBe(
      "Nenhum ambiente teve movimento nos últimos 30 dias. 2 leituras falharam.",
    );
  });
});
