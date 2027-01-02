/**
 * Da leitura do ficheiro à gravação, com as duas contagens pelo meio.
 *
 * A pré-visualização desconta o que já está registado para dizer quantos são
 * novos; a gravação volta a olhar, porque entre as duas pode ter entrado alguma
 * coisa. As duas testadas em separado davam certo, e era juntas que perdiam
 * movimentos: por isso aqui se faz sempre o caminho todo.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MockRepository } from "@/lib/data/mock-repository";

vi.mock("@/lib/data", async () => {
  const { MockRepository: M } = await import("@/lib/data/mock-repository");
  const repo = new M();
  return { getRepository: () => repo };
});

import { getRepository } from "@/lib/data";
import { buildBrokerPreview } from "./broker-import";
import { commitTradesImport } from "./trades-import";

const repo = getRepository() as unknown as MockRepository;
let n = 0;
let ESPACO = "";

/** Uma parcela: o dia, e duas unidades a dez euros. */
const ficheiro = (nome: string, dias: string[]) =>
  new File(
    [
      ["Data;Produto;Quantidade;Preço;Valor", ...dias.map((d) => `${d};Fundo Exemplo;2;10,00;20,00`)].join(
        "\n",
      ),
    ],
    nome,
    { type: "text/csv" },
  );

const ler = async (...files: File[]) =>
  (await buildBrokerPreview({ spaceId: ESPACO, files })).files.flatMap((f) => f.groups);
const gravar = (groups: Awaited<ReturnType<typeof ler>>) =>
  commitTradesImport({ spaceId: ESPACO, userId: "u1", groups });
const registados = async () => (await repo.listAssetTrades(ESPACO)).length;

const D = "05-01-2026";

beforeEach(() => {
  vi.restoreAllMocks();
  n += 1;
  ESPACO = `corretora-leitura-${n}`;
});

describe("ler e gravar o ficheiro da corretora", () => {
  it("três parcelas iguais com duas já registadas: entra a que falta", async () => {
    await gravar(await ler(ficheiro("a.csv", [D, D])));
    expect(await registados()).toBe(2);

    const groups = await ler(ficheiro("b.csv", [D, D, D]));
    expect(groups[0]).toMatchObject({ duplicates: 2 });
    expect(groups[0]!.trades).toHaveLength(1);

    expect(await gravar(groups)).toMatchObject({ tradesImported: 1, jaRegistados: 0, faltam: 0 });
    expect(await registados()).toBe(3);

    // E repetir do mesmo ecrã, com a mesma leitura, não acrescenta outra.
    expect(await gravar(groups)).toMatchObject({ tradesImported: 0, jaRegistados: 1 });
    expect(await registados()).toBe(3);
    // Nem voltar a ler o ficheiro.
    await gravar(await ler(ficheiro("b.csv", [D, D, D])));
    expect(await registados()).toBe(3);
  });

  it("dois ficheiros que se sobrepõem, com parcelas já registadas", async () => {
    await gravar(await ler(ficheiro("a.csv", [D, D])));
    // Os dois trazem a parcela nova, e o segundo traz ainda mais uma.
    const groups = await ler(ficheiro("b.csv", [D, D, D]), ficheiro("c.csv", [D, D, D, D]));
    await gravar(groups);
    expect(await registados()).toBe(4);
    await gravar(groups);
    expect(await registados()).toBe(4);
  });

  it("falha a meio com parcelas já registadas: repetir ou reler completa o que falta", async () => {
    await gravar(await ler(ficheiro("a.csv", [D, D])));
    const dias = [
      ...Array.from({ length: 120 }, (_, i) =>
        new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10).split("-").reverse().join("-"),
      ),
      D, D, D,
    ];
    const groups = await ler(ficheiro("b.csv", dias));
    const original = repo.createAssetTrades.bind(repo);
    vi.spyOn(repo, "createAssetTrades")
      .mockImplementationOnce(original)
      .mockRejectedValueOnce(new Error("ligação perdida"));
    expect(await gravar(groups)).toMatchObject({ tradesImported: 100, faltam: 21, falhou: true });

    vi.restoreAllMocks();
    // Meio do caminho reler, meio repetir: os dois têm de chegar ao mesmo sítio.
    const reler = await ler(ficheiro("b.csv", dias));
    expect(await gravar(groups)).toMatchObject({ tradesImported: 21, faltam: 0, falhou: false });
    expect(await registados()).toBe(123);
    await gravar(reler);
    expect(await registados()).toBe(123);
  });
});
