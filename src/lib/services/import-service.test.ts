/**
 * Importar um extrato em blocos, e o que acontece quando um deles falha.
 *
 * O que se mede é o que ficou gravado, comparado com o que a app disse que
 * ficou gravado: uma contagem errada aqui é uma pessoa a importar outra vez o
 * que já tem, ou a dar por importado o que se perdeu.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MockRepository } from "@/lib/data/mock-repository";
import { EscritaIncertaError } from "@/lib/data/repository";
import type { ImportCommitPayload, ImportCommitRow } from "@/lib/import/types";
import type { TargetSpace } from "@/lib/space";

vi.mock("@/lib/data", async () => {
  const { MockRepository: M } = await import("@/lib/data/mock-repository");
  const repo = new M();
  return { getRepository: () => repo };
});

import { getRepository } from "@/lib/data";
import { buildImportPreview, commitImport, descreverImportacao } from "./import-service";

const repo = getRepository() as unknown as MockRepository;

let n = 0;
let CASA = "";
let FERIAS = "";
/** O plano de Férias; Casa é sempre completo. */
let planoFerias: "free" | "full" = "full";

function ambiente(id: string, name: string, plan: "free" | "full" = "full"): TargetSpace {
  const membros = [
    { id: `${id}-ana`, spaceId: id, name: "Ana", linkedUserId: "u-ana" },
    { id: `${id}-rui`, spaceId: id, name: "Rui", linkedUserId: "u-rui" },
  ];
  return {
    space: { id, name, plan, createdAt: "2026-01-01T00:00:00Z" },
    members: membros,
    fullMembers: membros,
    viewerMemberId: `${id}-ana`,
    viewerRole: "full",
    congelado: false,
  };
}

/** Dez despesas por dia, da mais recente para a mais antiga, como no extrato. */
function linhas(quantas: number, spaceId: string, prefixo = "tx"): ImportCommitRow[] {
  return Array.from({ length: quantas }, (_, i) => ({
    uid: `${prefixo}-${i}`,
    description: `Compra ${i}`,
    transactionDate: new Date(Date.UTC(2026, 0, 1 + Math.floor(i / 10))).toISOString().slice(0, 10),
    amountCents: 100 + i,
    categoryId: null,
    kind: "shared" as const,
    spaceId,
  })).reverse();
}

function importar(rows: ImportCommitRow[], extra: Partial<ImportCommitPayload> = {}) {
  return commitImport({
    payload: {
      defaultSpaceId: CASA,
      source: "activo",
      fileName: "extrato.csv",
      rowCount: rows.length,
      duplicateCount: 0,
      payerId: `${CASA}-ana`,
      splitType: "EQUAL",
      rows,
      ...extra,
    },
    targets: [ambiente(CASA, "Casa"), ambiente(FERIAS, "Férias", planoFerias)],
    defaultSpaceId: CASA,
    userId: "u-ana",
  });
}

const gravadas = (spaceId: string) =>
  repo.listExpenses({ spaceId, viewerId: `${spaceId}-ana` });

/** Faz falhar a chamada número `qual` ao gravar um bloco. */
function falharNoBloco(qual: number, erro: Error = new Error("ligação perdida")) {
  const original = repo.createExpenses.bind(repo);
  let chamada = 0;
  return vi.spyOn(repo, "createExpenses").mockImplementation(async (...args) => {
    chamada += 1;
    if (chamada === qual) throw erro;
    return original(...args);
  });
}

beforeEach(() => {
  vi.restoreAllMocks();
  n += 1;
  CASA = `casa-imp-${n}`;
  FERIAS = `ferias-imp-${n}`;
  planoFerias = "full";
});

describe("importação em blocos", () => {
  it("entra tudo quando há mais linhas do que cabem num bloco", async () => {
    const espia = vi.spyOn(repo, "createExpenses");
    const r = await importar(linhas(257, CASA));

    expect(r).toMatchObject({ imported: 257, repetidas: 0, faltam: 0, falhou: false });
    expect(await gravadas(CASA)).toHaveLength(257);
    // Blocos a sério, e não uma escrita por linha.
    expect(espia.mock.calls.map((c) => c[1].length)).toEqual([100, 100, 57]);

    const [lote] = await repo.listImportBatches(CASA);
    expect(lote).toMatchObject({ importedCount: 257, lastTransactionDate: "2026-01-26" });
  });

  it("uma falha no segundo bloco diz quantas entraram e quantas faltam", async () => {
    falharNoBloco(2);
    const r = await importar(linhas(257, CASA));

    expect(r).toMatchObject({ imported: 100, faltam: 157, porConfirmar: 0, falhou: true });
    const la = await gravadas(CASA);
    expect(la).toHaveLength(100);

    // O lote diz o que entrou, e a última data também: tudo até ela está cá.
    const lotes = await repo.listImportBatches(CASA);
    expect(lotes).toHaveLength(1);
    expect(lotes[0]).toMatchObject({ importedCount: 100, lastTransactionDate: "2026-01-10" });
    expect(la.every((e) => e.transactionDate <= "2026-01-10")).toBe(true);

    const frase = descreverImportacao(r);
    expect(frase).toContain("Entraram 100 despesas (100 em Casa)");
    expect(frase).toContain("Faltam 157.");
    expect(frase).toContain("Podes importar outra vez");
    expect(frase).not.toMatch(/[—–]/);
  });

  it("repetir depois da falha completa o que faltava, sem duplicar", async () => {
    const rows = linhas(257, CASA);
    falharNoBloco(2);
    await importar(rows);
    vi.restoreAllMocks();

    const r = await importar(rows);
    expect(r).toMatchObject({ imported: 157, repetidas: 100, faltam: 0, falhou: false });

    const la = await gravadas(CASA);
    expect(la).toHaveLength(257);
    expect(new Set(la.map((e) => e.uid)).size).toBe(257);

    // Dois lotes, e cada um anula exatamente o que trouxe.
    const lotes = await repo.listImportBatches(CASA);
    expect(lotes.map((l) => l.importedCount).sort()).toEqual([100, 157]);
    const segundo = lotes.find((l) => l.importedCount === 157)!;
    expect(segundo.lastTransactionDate).toBe("2026-01-26");
    expect(await repo.undoImportBatch(segundo.id, CASA, "u-ana")).toBe(157);
    expect(await gravadas(CASA)).toHaveLength(100);
  });

  it("repetir uma importação que correu bem não grava nada nem deixa um lote vazio", async () => {
    const rows = linhas(30, CASA);
    await importar(rows);
    const r = await importar(rows);

    expect(r).toMatchObject({ imported: 0, repetidas: 30, faltam: 0, falhou: false });
    expect(await gravadas(CASA)).toHaveLength(30);
    expect(await repo.listImportBatches(CASA)).toHaveLength(1);
    expect(descreverImportacao(r)).toContain("30 já estavam registadas");
  });

  it("uma linha que já existe, ou que vem duas vezes, não conta nem estraga as outras", async () => {
    const rows = linhas(20, CASA);
    await importar([rows[7]!]);

    const r = await importar([...rows, rows[3]!]);
    expect(r).toMatchObject({ imported: 19, repetidas: 2, faltam: 0, falhou: false });
    expect(await gravadas(CASA)).toHaveLength(20);
  });

  it("uma linha que outra pessoa grava entretanto também não conta", async () => {
    const rows = linhas(20, CASA);
    await importar([rows[7]!]);
    // A leitura inicial não a viu: entrou entre a leitura e a escrita.
    vi.spyOn(repo, "listExpenseUids").mockResolvedValueOnce([]);

    const r = await importar(rows);
    expect(r).toMatchObject({ imported: 19, repetidas: 1, faltam: 0, falhou: false });
    const lotes = await repo.listImportBatches(CASA);
    expect(lotes.map((l) => l.importedCount).sort()).toEqual([1, 19].sort());
  });

  it("uma despesa apagada pode voltar a ser importada, como até aqui", async () => {
    const rows = linhas(5, CASA);
    await importar(rows);
    const [uma] = await gravadas(CASA);
    await repo.softDeleteExpense(uma!.id, CASA, "u-ana");

    const r = await importar(rows);
    expect(r).toMatchObject({ imported: 1, repetidas: 4 });
    expect(await gravadas(CASA)).toHaveLength(5);
  });

  it("com vários ambientes, o que ficou gravado no primeiro conta e o resto falta", async () => {
    // Casa entra num bloco; Férias falha no segundo dos seus dois.
    const rows = [...linhas(40, CASA, "c"), ...linhas(150, FERIAS, "f")];
    falharNoBloco(3);
    const r = await importar(rows);

    expect(r).toMatchObject({ imported: 140, faltam: 50, falhou: true });
    expect(r.perSpace).toEqual([
      { spaceName: "Casa", count: 40 },
      { spaceName: "Férias", count: 100 },
    ]);
    expect(await gravadas(CASA)).toHaveLength(40);
    expect(await gravadas(FERIAS)).toHaveLength(100);

    vi.restoreAllMocks();
    const outra = await importar(rows);
    expect(outra).toMatchObject({ imported: 50, repetidas: 140, faltam: 0, falhou: false });
    expect(await gravadas(CASA)).toHaveLength(40);
    expect(await gravadas(FERIAS)).toHaveLength(150);
  });

  it("falhar logo no primeiro bloco não deixa um lote vazio no histórico", async () => {
    falharNoBloco(1);
    const r = await importar(linhas(30, CASA));
    expect(r).toMatchObject({ imported: 0, faltam: 30, falhou: true });
    expect(await repo.listImportBatches(CASA)).toHaveLength(0);
    expect(descreverImportacao(r)).toContain("não entrou nenhuma despesa. Faltam 30.");
  });

  it("quando não se sabe se o bloco entrou, não se afirma nem uma coisa nem outra", async () => {
    falharNoBloco(2, new EscritaIncertaError("sem resposta"));
    const r = await importar(linhas(257, CASA));
    expect(r).toMatchObject({ imported: 100, porConfirmar: 100, faltam: 57, falhou: true });
    expect(descreverImportacao(r)).toContain("Não consegui confirmar se mais 100 entraram.");
  });

  it("sem saber o que já lá está, não grava nada", async () => {
    vi.spyOn(repo, "listExpenseUids").mockRejectedValueOnce(new Error("sem ligação"));
    const r = await importar(linhas(30, CASA));
    expect(r).toMatchObject({ imported: 0, faltam: 30, falhou: true });
    expect(await gravadas(CASA)).toHaveLength(0);
  });

  it("não conseguir acertar o lote não desfaz nem falha a importação", async () => {
    vi.spyOn(repo, "updateImportBatch").mockRejectedValue(new Error("x"));
    const r = await importar(linhas(120, CASA));
    expect(r).toMatchObject({ imported: 120, faltam: 0, falhou: false });
  });
});

describe("a categoria de cada linha", () => {
  const criar = (spaceId: string, name: string) =>
    repo.createCategory({ spaceId, name, color: "#000000" });

  it("vale a do ambiente para onde a linha vai, e as padrão", async () => {
    const [padrao] = await repo.listCategories();
    const daCasa = await criar(CASA, "Obras");
    const dasFerias = await criar(FERIAS, "Hotel");
    const espia = vi.spyOn(repo, "listCategories");

    const r = await importar([
      { ...linhas(1, CASA, "a")[0]!, categoryId: daCasa.id },
      { ...linhas(1, CASA, "b")[0]!, categoryId: padrao!.id },
      // A categoria existe, mas é de outro ambiente da mesma pessoa.
      { ...linhas(1, CASA, "c")[0]!, categoryId: dasFerias.id },
      { ...linhas(1, FERIAS, "d")[0]!, categoryId: dasFerias.id },
      { ...linhas(1, FERIAS, "e")[0]!, categoryId: daCasa.id },
    ]);

    expect(r).toMatchObject({ imported: 5, semCategoria: 2, falhou: false });
    const categoria = async (spaceId: string) =>
      Object.fromEntries((await gravadas(spaceId)).map((e) => [e.uid, e.categoryId]));
    expect(await categoria(CASA)).toEqual({ "a-0": daCasa.id, "b-0": padrao!.id, "c-0": null });
    expect(await categoria(FERIAS)).toEqual({ "d-0": dasFerias.id, "e-0": null });
    // Uma leitura por ambiente, e não uma por linha.
    expect(espia).toHaveBeenCalledTimes(2);
  });

  it("uma categoria apagada entretanto não prende o ficheiro, e diz-se", async () => {
    const cat = await criar(CASA, "Obras");
    const rows = linhas(3, CASA).map((l) => ({ ...l, categoryId: cat.id }));
    await repo.deleteCategory(cat.id, CASA);

    const r = await importar(rows);
    expect(r).toMatchObject({ imported: 3, semCategoria: 3, falhou: false });
    expect(descreverImportacao(r)).toContain("3 ficaram sem categoria");
    // Repetir não volta a falar delas: já lá estavam.
    expect(await importar(rows)).toMatchObject({ imported: 0, semCategoria: 0 });
  });

  it("sem conseguir ler as categorias, não grava nada", async () => {
    vi.spyOn(repo, "listCategories").mockRejectedValueOnce(new Error("sem ligação"));
    const r = await importar(linhas(2, CASA).map((l) => ({ ...l, categoryId: "cat_x" })));
    expect(r).toMatchObject({ imported: 0, faltam: 2, falhou: true });
    expect(await gravadas(CASA)).toHaveLength(0);
  });
});

describe("o limite de um ambiente gratuito", () => {
  beforeEach(() => {
    planoFerias = "free";
  });

  it("recusa antes de gravar, em qualquer ambiente, e diz quantas cabem", async () => {
    await importar(linhas(95, FERIAS, "velha"));
    const rows = [...linhas(3, CASA, "c"), ...linhas(6, FERIAS, "f")];

    await expect(importar(rows)).rejects.toThrow(
      "Em Férias ainda cabem 5 despesas e esta importação traz 6 novas.",
    );
    // Nem o que cabia, nem o ambiente que não tem limite, nem um lote vazio.
    expect(await gravadas(CASA)).toHaveLength(0);
    expect(await gravadas(FERIAS)).toHaveLength(95);
    expect(await repo.listImportBatches(FERIAS)).toHaveLength(1);

    // À conta certa, entra.
    expect(await importar(rows.slice(0, 8))).toMatchObject({ imported: 8, falhou: false });
    expect(await gravadas(FERIAS)).toHaveLength(100);
  });

  it("as que já lá estão não contam: um ambiente cheio aceita repetir o ficheiro", async () => {
    const rows = linhas(100, FERIAS);
    await importar(rows);
    expect(await importar(rows)).toMatchObject({ imported: 0, repetidas: 100, falhou: false });
    await expect(importar([...rows, linhas(1, FERIAS, "nova")[0]!])).rejects.toThrow(
      "Em Férias não cabem mais despesas e esta importação traz 1 nova.",
    );
  });

  it("um ambiente completo não tem limite", async () => {
    expect(await importar(linhas(130, CASA))).toMatchObject({ imported: 130 });
  });
});

describe("um ficheiro que não se lê nunca desaparece calado", () => {
  const prever = (files: File[]) =>
    buildImportPreview({
      files,
      source: "banco",
      targets: [ambiente(CASA, "Casa")],
      defaultSpaceId: CASA,
    });

  it("uma folha recusada diz o motivo, e não culpa as colunas", async () => {
    const XLSX = await import("xlsx");
    const ws = XLSX.utils.aoa_to_sheet([["Data"]]);
    XLSX.utils.sheet_add_aoa(ws, [["fim"]], { origin: "A60000" });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Folha1");
    const buf: Buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
    await expect(prever([new File([new Uint8Array(buf)], "grande.xlsx")])).rejects.toThrow(
      /grande\.xlsx.*60 000/,
    );
  });

  it("com vários ficheiros, o que falhou vem dito pelo nome", async () => {
    const bom = new File(
      ["Data;Descrição;Valor\n02-01-2026;Café;-1,20\n03-01-2026;Pão;-2,30\n"],
      "bom.csv",
    );
    const p = await prever([bom, new File(["nada que se leia"], "estranho.csv")]);
    expect(p.rowCount).toBe(2);
    expect(p.failedFiles).toEqual(["estranho.csv"]);
  });
});
