/**
 * Leitura de ficheiros Excel — com foco no sinal dos números.
 *
 * Estes testes existem por causa de uma venda importada como compra. A causa não
 * era o leitor de valores nem a deteção de colunas (ambos foram testados e
 * acertam): era este ficheiro a ler a célula **como o Excel a desenha**. O
 * formato "negativo a vermelho" mostra `-23` como `23`, e uma quantidade sem
 * sinal é uma compra.
 *
 * Os ficheiros são construídos aqui, com formatos reais do Excel. Nenhum
 * ficheiro do Tiago entra no repositório — são movimentos financeiros a sério e
 * isto é público.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";
import {
  comPrototiposGuardados,
  FicheiroRecusado,
  MAX_IMPORT_ROWS,
  readUploadToGrid,
} from "./read-file";
import { detectTradeMapping, rowsToTrades } from "./trades";

/** Um .xlsx de uma coluna só, com o formato de número indicado. */
function folhaComFormato(valor: number, formato?: string): File {
  const ws = XLSX.utils.aoa_to_sheet([["Quantidade"], [valor]]);
  if (formato) ws["A2"]!.z = formato;
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Folha1");
  const buf: Buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  return new File([new Uint8Array(buf)], "teste.xlsx");
}

describe("o sinal negativo sobrevive ao formato do Excel", () => {
  const formatos: [string, string | undefined][] = [
    ["General", undefined],
    ["milhares simples", "#,##0"],
    ["negativo a vermelho, sem sinal", "#,##0;[Red]#,##0"],
    ["negativo entre parênteses", "#,##0;(#,##0)"],
    ["negativo a vermelho, com sinal", "#,##0.00;[Red]-#,##0.00"],
  ];

  for (const [nome, formato] of formatos) {
    it(`lê -23 como negativo com o formato "${nome}"`, async () => {
      const grid = await readUploadToGrid(folhaComFormato(-23, formato));
      const lido = Number(grid[1]![0]);
      expect(lido).toBe(-23);
    });
  }

  it("não estraga os positivos nem os decimais", async () => {
    expect(Number((await readUploadToGrid(folhaComFormato(7)))[1]![0])).toBe(7);
    expect(Number((await readUploadToGrid(folhaComFormato(13.98)))[1]![0])).toBe(13.98);
  });
});

describe("uma venda da corretora continua uma venda", () => {
  /** Cabeçalho no formato da Degiro, sem dados reais. */
  const CABECALHO = [
    "Data", "Hora", "Produto", "ISIN", "Bolsa de referência", "Bolsa",
    "Quantidade", "Preços", "", "Valor local", "", "Valor EUR",
    "Taxa de Câmbio", "Taxa Autofx", "Custos", "Total EUR", "ID da Ordem",
  ];

  /** Quantidade negativa e dinheiro a entrar: é uma venda. */
  const VENDA = [
    "09-12-2021", "17:30", "ACME OFFSHORE PARTNERS", "MH0000000000", "NDQ", "NDQ",
    -23, 13.98, "USD", 321.54, "USD", 284.6,
    1.1298, "", -0.5, 284.1, "ord-1",
  ];

  /** Quantidade positiva e dinheiro a sair: é uma compra. */
  const COMPRA = [
    "16-08-2021", "15:30", "ACME OFFSHORE PARTNERS", "MH0000000000", "NDQ", "NDQ",
    7, 18.6, "USD", -130.2, "USD", -110.8,
    1.1751, "", -0.5, -111.3, "ord-2",
  ];

  function ficheiro(formatoQuantidade: string | undefined): File {
    const ws = XLSX.utils.aoa_to_sheet([CABECALHO, VENDA, COMPRA]);
    if (formatoQuantidade) {
      ws["G2"]!.z = formatoQuantidade;
      ws["G3"]!.z = formatoQuantidade;
    }
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Transactions");
    const buf: Buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
    return new File([new Uint8Array(buf)], "Transactions.xlsx");
  }

  // O formato que dava o bug fica explicitamente na lista.
  for (const formato of [undefined, "#,##0", "#,##0;[Red]#,##0"]) {
    it(`a venda é lida como venda (formato: ${formato ?? "General"})`, async () => {
      const grid = await readUploadToGrid(ficheiro(formato));
      const mapping = detectTradeMapping(grid);
      expect(mapping).not.toBeNull();

      const movimentos = rowsToTrades(grid, mapping!);
      expect(movimentos).toHaveLength(2);
      expect(movimentos[0]!.kind).toBe("venda");
      expect(movimentos[0]!.quantity).toBe(23);
      expect(movimentos[1]!.kind).toBe("compra");
      expect(movimentos[1]!.quantity).toBe(7);
    });
  }

  it("a moeda e o câmbio sobrevivem à leitura", async () => {
    const grid = await readUploadToGrid(ficheiro(undefined));
    const movimentos = rowsToTrades(grid, detectTradeMapping(grid)!);
    expect(movimentos[0]!.currency).toBe("USD");
    expect(movimentos[0]!.fxRate).toBeCloseTo(1.1298, 4);
  });
});

describe("um ficheiro não mexe nos objetos de base do JavaScript", () => {
  const antes = {
    objeto: Reflect.ownKeys(Object.prototype),
    construtor: Reflect.ownKeys(Object),
    metodo: Reflect.ownKeys(Object.prototype.toString),
    lista: Reflect.ownKeys(Array.prototype),
  };
  const agora = () => ({
    objeto: Reflect.ownKeys(Object.prototype),
    construtor: Reflect.ownKeys(Object),
    metodo: Reflect.ownKeys(Object.prototype.toString),
    lista: Reflect.ownKeys(Array.prototype),
  });

  // Uma falha aqui não pode estragar os testes que vêm a seguir.
  afterEach(() => {
    for (const o of [Object.prototype, Object, Object.prototype.toString, Array.prototype]) {
      Reflect.deleteProperty(o, "marca");
    }
  });

  // A biblioteca é substituída a meio da leitura por uma que mexe num objeto de
  // base: o que se testa é a proteção à volta dela, seja qual for o ficheiro.
  for (const [nome, alvo] of [
    ["Object.prototype", Object.prototype],
    ["Object", Object],
    ["toString", Object.prototype.toString],
  ] as const) {
    it(`a leitura de Excel recusa e repõe tudo (${nome})`, async () => {
      const espia = vi.spyOn(XLSX.utils, "sheet_to_json").mockImplementation(() => {
        Object.assign(alvo, { marca: 1 });
        return [];
      });
      try {
        await expect(readUploadToGrid(folhaComFormato(1))).rejects.toThrow(FicheiroRecusado);
      } finally {
        espia.mockRestore();
      }
      expect(agora()).toEqual(antes);
    });
  }

  it("repõe também quando a leitura rebenta, e o motivo é o da recusa", () => {
    const original = Array.prototype.at;
    expect(() =>
      comPrototiposGuardados(() => {
        Object.assign(Object.prototype, { marca: 1 });
        Object.assign(Array.prototype, { marca: 1, at: () => "trocado" });
        throw new Error("a biblioteca rebentou");
      }),
    ).toThrow(FicheiroRecusado);
    expect(agora()).toEqual(antes);
    expect(Array.prototype.at).toBe(original);
  });

  it("um erro normal passa como veio", () => {
    expect(() =>
      comPrototiposGuardados(() => {
        throw new Error("ficheiro estragado");
      }),
    ).toThrow("ficheiro estragado");
  });
});

describe("uma folha grande demais é recusada, nunca cortada", () => {
  /** Uma folha com `linhas` seguidas e, se pedido, mais uma perdida lá em baixo. */
  function folha(linhas: number, perdida?: number, tipo: XLSX.BookType = "xlsx"): File {
    const ws = XLSX.utils.aoa_to_sheet(Array.from({ length: linhas }, (_, i) => [i + 1]));
    if (perdida) XLSX.utils.sheet_add_aoa(ws, [["fim"]], { origin: `A${perdida}` });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Folha1");
    const buf: Buffer = XLSX.write(wb, { type: "buffer", bookType: tipo });
    return new File([new Uint8Array(buf)], `grande.${tipo}`);
  }

  it("no limite exato lê-se inteira", async () => {
    const grid = await readUploadToGrid(folha(MAX_IMPORT_ROWS));
    expect(grid).toHaveLength(MAX_IMPORT_ROWS);
    expect(grid.at(-1)).toEqual([String(MAX_IMPORT_ROWS)]);
  });

  it("uma linha a mais recusa e diz quantas são", async () => {
    const lida = readUploadToGrid(folha(MAX_IMPORT_ROWS + 1));
    await expect(lida).rejects.toThrow(FicheiroRecusado);
    await expect(lida).rejects.toThrow(/50 001.*50 000/);
  });

  for (const tipo of ["xlsx", "biff8", "ods"] as const) {
    it(`uma linha perdida muito abaixo do limite também conta (${tipo})`, async () => {
      await expect(readUploadToGrid(folha(3, 60_000, tipo))).rejects.toThrow(FicheiroRecusado);
    });
  }
});
