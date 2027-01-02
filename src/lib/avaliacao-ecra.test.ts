import { describe, expect, it } from "vitest";
import { CENARIOS_POR_OMISSAO, avaliarCenarios } from "@/lib/domain";
import { lerNumero, pctTxt, resumirAvaliacao } from "./avaliacao-ecra";

function avaliar(precoAtualCents: number | null, dividaLiquidaCents = 0) {
  const r = avaliarCenarios({
    base: {
      fcfCents: 1_000_000_000_00,
      crescimentoPerpetuoPct: 2,
      descontoPct: 8.5,
      anos: 10,
      anosPrimeiraFase: 5,
      dividaLiquidaCents,
      acoes: 100_000_000,
      precoAtualCents,
    },
    cenarios: CENARIOS_POR_OMISSAO,
    margemPct: 30,
  });
  if ("erro" in r) throw new Error(r.erro);
  return { ok: r.ok, resumo: resumirAvaliacao(r.ok, precoAtualCents) };
}

describe("resumirAvaliacao", () => {
  it("o preço justo não traz a margem descontada, e o de compra traz", () => {
    const { ok, resumo } = avaliar(null);
    expect(resumo.justoCents).toBeGreaterThan(ok.precoPonderadoCents);
    expect(ok.precoPonderadoCents / resumo.justoCents).toBeCloseTo(0.7, 4);
    expect(resumo.menorCents).toBeLessThan(resumo.justoCents);
    expect(resumo.maiorCents).toBeGreaterThan(resumo.justoCents);
  });

  it("sem cotação não dá veredicto nem diferença", () => {
    const { resumo } = avaliar(null);
    expect(resumo.veredicto).toBe("sem-preco");
    expect(resumo.diferencaPct).toBeNull();
    expect(resumo.faltaDescerPct).toBeNull();
  });

  it("separa cara, barata sem folga e dentro do preço de compra", () => {
    const { ok, resumo } = avaliar(null);
    const cara = avaliar(resumo.justoCents + 1000).resumo;
    expect(cara.veredicto).toBe("cara");
    expect(cara.diferencaPct).toBeLessThan(0);
    const meio = avaliar(Math.round((resumo.justoCents + ok.precoPonderadoCents) / 2)).resumo;
    expect(meio.veredicto).toBe("sem-folga");
    expect(meio.diferencaPct).toBeGreaterThan(0);
    expect(meio.faltaDescerPct).toBeGreaterThan(0);
    const dentro = avaliar(ok.precoPonderadoCents - 1000).resumo;
    expect(dentro.veredicto).toBe("dentro");
    expect(dentro.faltaDescerPct).toBeNull();
  });

  it("uma dívida maior do que a empresa não dá preço justo nenhum", () => {
    expect(avaliar(1000, 900_000_000_000_00).resumo.veredicto).toBe("sem-valor");
  });
});

describe("números escritos à portuguesa", () => {
  it("lê a vírgula e recusa o vazio em vez de o ler como zero", () => {
    expect(lerNumero("7,5")).toBe(7.5);
    expect(lerNumero("-2")).toBe(-2);
    expect(lerNumero(" ")).toBeNaN();
    expect(lerNumero("-")).toBeNaN();
  });
  it("escreve com vírgula", () => {
    expect(pctTxt(16.14)).toBe("16,1%");
    expect(pctTxt(-3)).toBe("−3%");
  });
});
