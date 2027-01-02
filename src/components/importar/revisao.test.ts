import { describe, expect, it } from "vitest";
import {
  colunasDaCorretora,
  colunasDoExtrato,
  dataPt,
  periodo,
  resumoDaCorretora,
} from "./revisao";

describe("colunas lidas", () => {
  it("só fala das que existem, e dá número às que não têm nome", () => {
    const mapa = { headerRow: 0, dateCol: 0, descriptionCol: 2, amountCol: -1, debitCol: 3, creditCol: 4, invertSign: false };
    expect(colunasDoExtrato(mapa, ["Data", "Data valor", "Descritivo", "Débito", ""])).toEqual([
      { campo: "Data", coluna: "Data" },
      { campo: "Descrição", coluna: "Descritivo" },
      { campo: "Débito (gastos)", coluna: "Débito" },
      { campo: "Crédito (entradas)", coluna: "Coluna 5" },
    ]);
  });

  it("numa lista de posições o preço tem outro nome por dentro", () => {
    expect(colunasDaCorretora({ nameCol: 0, quantityCol: 1, unitPriceCol: 2 }, ["Produto", "Qtd", "Fecho"])).toContainEqual(
      { campo: "Preço por unidade", coluna: "Fecho" },
    );
  });
});

it("o período vai do mais antigo ao mais recente, venha o ficheiro por que ordem vier", () => {
  const linhas = ["2026-03-09", "2026-01-31", "2026-02-10"].map((transactionDate) => ({ transactionDate }));
  expect(periodo(linhas)).toEqual({ de: "2026-01-31", ate: "2026-03-09" });
  expect(periodo([])).toBeNull();
  expect(dataPt("2026-03-09")).toBe("09/03/2026");
});

describe("resumo da corretora", () => {
  const t = (p: object) => ({
    date: "2026-01-05", name: "ACME", kind: "compra", quantity: 2, unitPriceCents: 1000,
    amountCents: 2000, currency: null, fxRate: null, ...p,
  });
  const ficheiro = (groups: object[], holdings: object[] = [], duplicates = 0) =>
    ({ groups, holdings, duplicates }) as unknown as Parameters<typeof resumoDaCorretora>[0][number];

  it("não conta o que a gravação deixa de fora", () => {
    const r = resumoDaCorretora([
      ficheiro([
        {
          name: "ACME",
          existingAssetId: null,
          trades: [
            t({}),
            t({ kind: "venda", amountCents: 500 }),
            t({ currency: "USD", amountCents: 1100, fxRate: 1.1 }),
            t({ currency: "USD" }),
            t({ amountCents: null, unitPriceCents: null }),
          ],
        },
      ]),
    ]);
    expect(r).toMatchObject({
      movimentos: 3, semCambio: 1, semValor: 1, compradoCents: 3000, vendidoCents: 500, investimentos: 1, novos: 1,
    });
  });

  it("o mesmo investimento em dois ficheiros é um só", () => {
    const g = (name: string, existingAssetId: string | null) => ({ name, existingAssetId, trades: [t({})] });
    const r = resumoDaCorretora([ficheiro([g("ACME", null)], [], 2), ficheiro([g("acme ", null), g("Beta", "a1")])]);
    expect(r).toMatchObject({ investimentos: 2, novos: 1, repetidos: 2 });
  });
});
