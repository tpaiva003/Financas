/**
 * O que a pessoa lê quando a importação falha a meio.
 *
 * O serviço conta; isto confirma que a contagem chega ao ecrã, e que o que
 * entrou aparece nas páginas em vez de ficar escondido atrás do erro.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MockRepository } from "@/lib/data/mock-repository";

const ESPACO = "casa-importar-actions";
const revalidadas: string[] = [];
const estado = vi.hoisted(() => ({ plano: "full" }));

vi.mock("@/lib/data", async () => {
  const { MockRepository: M } = await import("@/lib/data/mock-repository");
  const repo = new M();
  return { getRepository: () => repo };
});
vi.mock("next/cache", () => ({ revalidatePath: (p: string) => void revalidadas.push(p) }));
vi.mock("@/lib/session", () => ({ requireUser: async () => ({}), getUser: async () => ({}) }));
vi.mock("next/navigation", () => ({ redirect: () => {} }));
vi.mock("@/lib/space", () => {
  const membros = [{ id: "m1", spaceId: "casa-importar-actions", name: "Ana", linkedUserId: "u1" }];
  const ambiente = {
    space: { id: "casa-importar-actions", name: "Casa", get plan() { return estado.plano; }, createdAt: "" },
    members: membros,
    fullMembers: membros,
    viewerRole: "full",
    viewerMemberId: "m1",
    congelado: false,
  };
  return {
    getSpaceContext: async () => ({
      ...ambiente,
      user: { id: "u1", name: "Ana", email: "ana@example.com" },
      spaces: [ambiente.space],
    }),
    getTargetSpace: async () => ambiente,
    SPACE_COOKIE: "espaco",
  };
});

import { getRepository } from "@/lib/data";
import { commitImportAction } from "../actions/importacao";
import { commitBrokerAction } from "../patrimonio/importar/actions";

const repo = getRepository() as unknown as MockRepository;

function pedido(payload: unknown): FormData {
  const fd = new FormData();
  fd.set("payload", JSON.stringify(payload));
  return fd;
}

beforeEach(() => {
  vi.restoreAllMocks();
  revalidadas.length = 0;
  estado.plano = "full";
});

describe("commitImportAction", () => {
  const payload = {
    defaultSpaceId: ESPACO,
    source: "activo",
    fileName: "extrato.csv",
    rowCount: 120,
    duplicateCount: 0,
    payerId: "m1",
    splitType: "EQUAL",
    rows: Array.from({ length: 120 }, (_, i) => ({
      uid: `uid-${i}`,
      description: `Compra ${i}`,
      transactionDate: i < 60 ? "2026-01-01" : "2026-01-02",
      amountCents: 100,
      categoryId: null,
      kind: "shared",
      spaceId: ESPACO,
    })),
  };

  it("diz o que entrou e o que falta, e repetir acaba o trabalho", async () => {
    const original = repo.createExpenses.bind(repo);
    vi.spyOn(repo, "createExpenses")
      .mockImplementationOnce(original)
      .mockRejectedValueOnce(new Error("ligação perdida"));

    const falhou = await commitImportAction({}, pedido(payload));
    expect(falhou.ok).toBeUndefined();
    expect(falhou.error).toContain("Entraram 60 despesas (60 em Casa). Faltam 60.");
    expect(revalidadas).toContain("/despesas");

    vi.restoreAllMocks();
    const repetiu = await commitImportAction({}, pedido(payload));
    expect(repetiu).toEqual({
      ok: true,
      message:
        "60 despesa(s) importada(s): 60 em Casa. 60 já estavam registadas e não entraram outra vez.",
    });
  });

  it("uma linha estragada recusa a importação antes de gravar, e diz qual é", async () => {
    const antes = (await repo.listExpenseUids(ESPACO)).length;
    const rows = [
      { ...payload.rows[0], uid: "boa-1" },
      { ...payload.rows[0], uid: "ma-1", description: "Café", transactionDate: "2026-02-30" },
    ];
    const r = await commitImportAction({}, pedido({ ...payload, rows }));
    expect(r.error).toContain('A linha "Café" tem uma data que não existe');
    expect(await repo.listExpenseUids(ESPACO)).toHaveLength(antes);
  });
});

describe("commitBrokerAction", () => {
  const mov = (dia: string) => ({
    date: dia,
    name: "Fundo Exemplo",
    kind: "compra",
    quantity: 1,
    unitPriceCents: 1000,
    amountCents: 1000,
    currency: null,
    fxRate: null,
    exchange: null,
  });
  const grupoDe = (name: string, dias: string[]) => ({
    name,
    existingAssetId: null,
    duplicates: 0,
    trades: dias.map(mov),
  });

  it("diz o que entrou e o que falta, e repetir não duplica", async () => {
    const payload = {
      groups: [
        grupoDe("Fundo A de teste", ["2026-01-01", "2026-01-02"]),
        grupoDe("Fundo B de teste", ["2026-01-03"]),
      ],
      holdings: [{ name: "Posição de teste", quantity: 3, unitCostCents: 1, unitPriceCents: 2 }],
    };
    const original = repo.createAssetTrades.bind(repo);
    vi.spyOn(repo, "createAssetTrades")
      .mockImplementationOnce(original)
      .mockRejectedValueOnce(new Error("ligação perdida"));

    const falhou = await commitBrokerAction({}, pedido(payload));
    expect(falhou.error).toContain("Até aqui: 2 movimento(s)");
    expect(falhou.error).toContain("Por entrar: 1 movimento(s) e 1 posição(ões).");
    expect(falhou.error).toContain("Podes importar outra vez");

    vi.restoreAllMocks();
    const repetiu = await commitBrokerAction({}, pedido(payload));
    expect(repetiu.ok).toBe(true);
    expect(await repo.listAssetTrades(ESPACO)).toHaveLength(3);
    expect(await repo.listAssets(ESPACO)).toHaveLength(3);
  });

  it("um movimento estragado recusa a importação antes de criar o ativo", async () => {
    const antes = (await repo.listAssets(ESPACO)).length;
    const mau = { ...mov("2026-01-01"), amountCents: 10.5 };
    const r = await commitBrokerAction(
      {},
      pedido({ groups: [{ ...grupoDe("Fundo C de teste", []), trades: [mau] }], holdings: [] }),
    );
    expect(r.error).toContain("tem um valor que não consigo usar");
    expect(await repo.listAssets(ESPACO)).toHaveLength(antes);
  });

  it("uma posição que falha diz onde parou", async () => {
    vi.spyOn(repo, "createAsset").mockRejectedValueOnce(new Error("x"));
    const r = await commitBrokerAction(
      {},
      pedido({ groups: [], holdings: [{ name: "Outra de teste", quantity: 1 }] }),
    );
    expect(r.error).toContain("0 de 1 posição(ões)");
  });
});

describe("o limite de bens de um ambiente gratuito, na corretora", () => {
  const posicao = (name: string) => ({ name, quantity: 1, unitCostCents: 1, unitPriceCents: 1 });
  const grupo = (name: string, dia = "2026-03-01") => ({
    name,
    existingAssetId: null,
    trades: [
      {
        date: dia,
        name,
        kind: "compra",
        quantity: 1,
        unitPriceCents: 1000,
        amountCents: 1000,
        currency: null,
        fxRate: null,
        exchange: null,
      },
    ],
  });
  const nomes = async () => (await repo.listAssets(ESPACO)).map((a) => a.name);

  beforeEach(async () => {
    for (const a of await repo.listAssets(ESPACO)) await repo.deleteAsset(a.id, ESPACO);
    for (let i = 0; i < 8; i++) await commitBrokerAction({}, pedido({ holdings: [posicao(`Bem ${i}`)] }));
    estado.plano = "free";
  });

  it("conta os dois tipos de ficheiro juntos, e recusa antes de criar qualquer um", async () => {
    const r = await commitBrokerAction(
      {},
      pedido({ groups: [grupo("Novo A"), grupo("Novo B")], holdings: [posicao("Novo C")] }),
    );
    expect(r.error).toContain("Em Casa ainda cabem 2 bens e esta importação traz 3 novos.");
    expect(await nomes()).toHaveLength(8);
    expect(await repo.listAssetTrades(ESPACO)).toEqual(
      expect.not.arrayContaining([expect.objectContaining({ date: "2026-03-01" })]),
    );
  });

  it("um produto que já existe, ou que vem duas vezes, não gasta lugar", async () => {
    const r = await commitBrokerAction(
      {},
      pedido({
        groups: [grupo("Novo A"), grupo("novo a ", "2026-03-02"), grupo("Bem 0")],
        holdings: [posicao("Bem 1"), posicao("Novo A"), posicao("Novo C")],
      }),
    );
    expect(r.ok).toBe(true);
    expect(await nomes()).toHaveLength(10);

    // Cheio, continua a aceitar movimentos do que já lá está.
    const mais = await commitBrokerAction({}, pedido({ groups: [grupo("Novo A", "2026-03-09")] }));
    expect(mais.ok).toBe(true);
  });

  it("sem conseguir contar, não grava", async () => {
    vi.spyOn(repo, "listAssets").mockRejectedValueOnce(new Error("sem ligação"));
    const r = await commitBrokerAction({}, pedido({ groups: [grupo("Novo A")] }));
    expect(r.error).toContain("Não foi importado nada");
    expect(await nomes()).toHaveLength(8);
  });
});
