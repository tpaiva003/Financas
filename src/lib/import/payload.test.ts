import { describe, expect, it } from "vitest";
import { lerPayloadDaCorretora, lerPayloadDoExtrato, MAX_LINHAS } from "./payload";
import { detectMapping, rowsToTransactions } from "./columns";
import { detectTradeMapping, rowsToTrades } from "./trades";
import { detectHoldingMapping, rowsToHoldings } from "./holdings";
import { stableUid } from "@/lib/domain";

const linha = (extra: object = {}) => ({
  uid: "0123456789abcdef",
  description: "Compra de teste",
  transactionDate: "2026-02-28",
  amountCents: 1250,
  categoryId: null,
  kind: "shared",
  spaceId: "casa",
  ...extra,
});
const extrato = (rows: unknown[] = [linha()], extra: object = {}) =>
  lerPayloadDoExtrato(
    JSON.stringify({
      defaultSpaceId: "casa",
      source: "activo",
      fileName: "extrato.csv",
      rowCount: 1,
      duplicateCount: 0,
      payerId: "m1",
      splitType: "EQUAL",
      percentA: 50,
      soleMemberId: "",
      rows,
      saveTemplate: null,
      ...extra,
    }),
  );
const erro = (r: { dados: unknown } | { error: string }) => ("error" in r ? r.error : null);

const movimento = (extra: object = {}) => ({
  date: "2026-02-28",
  name: "Fundo de teste",
  kind: "compra",
  quantity: 1.5,
  unitPriceCents: 1000,
  amountCents: 1500,
  currency: null,
  fxRate: null,
  exchange: null,
  ...extra,
});
const corretora = (trades: unknown[], extra: object = {}) =>
  lerPayloadDaCorretora(
    JSON.stringify({
      groups: [{ name: "Fundo de teste", existingAssetId: null, duplicates: 0, trades }],
      holdings: [],
      saveTemplate: null,
      ...extra,
    }),
  );

describe("o que a leitura produz passa inteiro", () => {
  it("um extrato, com reembolsos e descrições feias", () => {
    const grid = [
      ["Data", "Descrição", "Valor"],
      ["05-01-2026", 'COMPRA "ÇÃO" 1234 <b> / 50%', "-1.234,56"],
      ["2026-01-06 10:00", "=ESTORNO", "10,00"],
      ["29/02/2024", "x".repeat(300), "-0,01"],
    ];
    const txs = rowsToTransactions(grid, detectMapping(grid)!, "activo");
    expect(txs).toHaveLength(3);
    const rows = txs.map((t) =>
      linha({
        uid: stableUid(t, 1),
        description: t.description,
        transactionDate: t.transactionDate,
        amountCents: t.amountCents,
        categoryId: "cat_1",
      }),
    );
    const r = extrato(rows);
    expect(erro(r)).toBeNull();
    expect("dados" in r && r.dados.rows).toEqual(rows);
  });

  it("movimentos da corretora, em moeda estrangeira e com frações", () => {
    const grid = [
      ["Data", "Produto", "Bolsa", "Quantidade", "Preço", "Valor", "Moeda", "Taxa de câmbio"],
      ["07-04-2025", "Empresa de teste", "NDQ", "-2,5", "141,24", "353,10", "USD", "1,0912"],
      ["08-04-2025", "Fundo de teste", "", "5", "112,50", "562,50", "EUR", ""],
    ];
    const trades = rowsToTrades(grid, detectTradeMapping(grid)!);
    expect(trades).toHaveLength(2);
    const r = corretora(trades);
    expect(erro(r)).toBeNull();
    expect("dados" in r && r.dados.groups[0]!.trades).toEqual(trades);
  });

  it("posições, com e sem preço", () => {
    const grid = [
      ["Produto", "Quantidade", "Preço de fecho"],
      ["Fundo de teste", "10,1234", "55,10"],
      ["Outro de teste", "3", ""],
    ];
    const holdings = rowsToHoldings(grid, detectHoldingMapping(grid)!);
    expect(holdings).toHaveLength(2);
    const r = corretora([], { holdings });
    expect(erro(r)).toBeNull();
    expect("dados" in r && r.dados.holdings).toEqual(holdings);
  });

  it("um campo de percentagem vazio não impede partes iguais", () => {
    expect(erro(extrato([linha()], { percentA: null }))).toBeNull();
    expect(erro(extrato([linha({ categoryId: "" })]))).toBeNull();
  });

  it("um formato estragado ignora-se, e o resto importa-se", () => {
    const r = extrato([linha()], { saveTemplate: { fingerprint: 3 } });
    expect("dados" in r && r.dados.saveTemplate).toBeNull();
  });
});

describe("o que não tem forma recusa-se", () => {
  it.each([
    ["30 de fevereiro", { transactionDate: "2026-02-30" }, "data que não existe"],
    ["data noutro formato", { transactionDate: "28/02/2026" }, "data que não existe"],
    ["data com hora", { transactionDate: "2026-02-28T10:00" }, "data que não existe"],
    ["meio cêntimo", { amountCents: 10.5 }, "valor que não consigo usar"],
    ["montante em texto", { amountCents: "1000" }, "valor que não consigo usar"],
    ["montante vazio", { amountCents: null }, "valor que não consigo usar"],
    ["montante absurdo", { amountCents: 1e15 }, "valor que não consigo usar"],
    ["tipo desconhecido", { kind: "outra" }, "inválidos"],
    ["uid vazio", { uid: "" }, "inválidos"],
    ["descrição vazia", { description: "  " }, "inválidos"],
  ])("%s", (_nome, extra, frase) => {
    expect(erro(extrato([linha(), linha(extra)]))).toContain(frase);
  });

  it("a mensagem diz qual é a linha, para se poder desligar", () => {
    const r = extrato([linha(), linha({ description: "Café", transactionDate: "2026-13-01" })]);
    expect(erro(r)).toBe('A linha "Café" tem uma data que não existe. Não foi importado nada.');
  });

  it("um número que o JSON deixa virar infinito", () => {
    const raw = JSON.stringify({ groups: [{ name: "x", trades: [movimento()] }] });
    expect(erro(lerPayloadDaCorretora(raw.replace("1.5", "1e999")))).toContain("quantidade");
  });

  it("linhas a mais", () => {
    expect(erro(extrato(Array.from({ length: MAX_LINHAS + 1 }, () => linha())))).toContain(
      "linhas a mais",
    );
    const metade = Array.from({ length: MAX_LINHAS / 2 + 1 }, () => movimento());
    const grupo = { name: "x", existingAssetId: null, trades: metade };
    expect(erro(corretora([], { groups: [grupo, grupo] }))).toContain("linhas a mais");
  });

  it.each([
    ["tipo", { kind: "swap" }],
    ["câmbio negativo", { fxRate: -1 }],
    ["quantidade negativa", { quantity: -1 }],
    ["moeda", { currency: "dólar" }],
    ["data", { date: "2026-02-30" }],
  ])("um movimento com %s inválido", (_nome, extra) => {
    expect(erro(corretora([movimento(extra)]))).toContain("Não foi importado nada");
  });

  it.each(["", "não é json", "null", "[]", "{}", '{"rows":{}}'])("%j não é um extrato", (raw) => {
    expect(erro(lerPayloadDoExtrato(raw))).toContain("inválidos");
  });
});
