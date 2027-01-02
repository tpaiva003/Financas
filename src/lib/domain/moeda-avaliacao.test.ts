import { describe, expect, it } from "vitest";
import { parseFundamentais, type Fundamentais } from "./fundamentais";
import {
  contasNaMoedaDaCotacao,
  formatNaMoeda,
  lerMoeda,
  taxaCruzada,
  type CambioDasContas,
} from "./moeda-avaliacao";

/** Empresa inventada, com números redondos. */
const empresa = (p: Partial<Fundamentais>): Fundamentais => ({
  ...parseFundamentais("{}"),
  moedaCotacao: "USD",
  moedaRelato: "USD",
  precoUnidade: 100,
  fcfBilioes: 10,
  dividaBilioes: 4,
  caixaBilioes: 2,
  ...p,
});
const cambio = (p: Partial<CambioDasContas> = {}): CambioDasContas => ({
  de: "DKK",
  para: "USD",
  taxa: 0.15,
  data: "2027-01-01",
  ...p,
});

describe("contasNaMoedaDaCotacao", () => {
  it("uma ação em dólares fica em dólares, sem converter nada", () => {
    expect(contasNaMoedaDaCotacao(empresa({}), null)).toEqual({
      moeda: "USD",
      precoUnidade: 100,
      fcfBilioes: 10,
      dividaBilioes: 4,
      caixaBilioes: 2,
      semCambio: false,
    });
  });

  it("contas noutra moeda passam para a da cotação, e o preço não se mexe", () => {
    const c = contasNaMoedaDaCotacao(empresa({ moedaRelato: "DKK" }), cambio());
    expect(c).toMatchObject({ moeda: "USD", precoUnidade: 100, fcfBilioes: 1.5, dividaBilioes: 0.6, caixaBilioes: 0.3 });
  });

  it("sem câmbio não preenche as contas", () => {
    const c = contasNaMoedaDaCotacao(empresa({ moedaRelato: "TWD" }), null);
    expect(c).toMatchObject({ precoUnidade: 100, fcfBilioes: null, dividaBilioes: null, caixaBilioes: null, semCambio: true });
  });

  it("recusa um câmbio de outras moedas ou ao contrário", () => {
    const d = empresa({ moedaRelato: "DKK" });
    expect(contasNaMoedaDaCotacao(d, cambio({ de: "SEK" })).semCambio).toBe(true);
    expect(contasNaMoedaDaCotacao(d, cambio({ de: "USD", para: "DKK" })).semCambio).toBe(true);
  });

  it("o que a fonte não trouxe continua em falta, e não a zero", () => {
    expect(contasNaMoedaDaCotacao(empresa({ moedaRelato: "DKK", dividaBilioes: null }), cambio()).dividaBilioes).toBeNull();
  });
});

describe("taxaCruzada", () => {
  it("passa pelo euro", () => {
    // 1 EUR = 7,5 DKK = 1,2 USD, logo 1 DKK = 0,16 USD.
    expect(taxaCruzada(7.5, 1.2)).toBeCloseTo(0.16, 10);
  });
  it("sem as duas taxas não há câmbio", () => {
    expect(taxaCruzada(0, 1.2)).toBeNull();
    expect(taxaCruzada(7.5, Number.NaN)).toBeNull();
  });
});

describe("formatNaMoeda", () => {
  it("escreve a moeda do estudo, e nunca € por omissão", () => {
    expect(formatNaMoeda(18940, "USD")).toBe("189,40\u00a0USD");
    expect(formatNaMoeda(18940, "EUR")).toContain("€");
    expect(formatNaMoeda(18940, null)).toBe("189,40");
  });
});

it("lerMoeda só aceita códigos de três letras", () => {
  expect(lerMoeda(" usd ")).toBe("USD");
  for (const v of ["", "€", "US", "DOLAR", null, undefined, 3]) expect(lerMoeda(v)).toBeNull();
});
