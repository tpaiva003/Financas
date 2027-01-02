/**
 * Gravar os movimentos da corretora em blocos.
 *
 * A diferença para as despesas é que aqui não há índice único que segure: dois
 * movimentos iguais são legítimos, e quem impede a carteira de duplicar é a
 * contagem. Por isso o que se testa é sobretudo repetir depois de uma falha.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MockRepository } from "@/lib/data/mock-repository";
import { EscritaIncertaError } from "@/lib/data/repository";
import type { TradeRow } from "@/lib/import/trades";

vi.mock("@/lib/data", async () => {
  const { MockRepository: M } = await import("@/lib/data/mock-repository");
  const repo = new M();
  return { getRepository: () => repo };
});

import { getRepository } from "@/lib/data";
import { commitTradesImport } from "./trades-import";

const repo = getRepository() as unknown as MockRepository;
let n = 0;
let ESPACO = "";

const compra = (i: number, extra: Partial<TradeRow> = {}): TradeRow => ({
  date: new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10),
  name: "Fundo Exemplo",
  kind: "compra",
  quantity: 2,
  unitPriceCents: 500,
  amountCents: 1000,
  currency: null,
  fxRate: null,
  exchange: "XET",
  ...extra,
});
const grupo = (name: string, trades: TradeRow[], existingAssetId: string | null = null) => ({
  name,
  existingAssetId,
  trades,
});
const importar = (groups: ReturnType<typeof grupo>[]) =>
  commitTradesImport({ spaceId: ESPACO, userId: "u1", groups });

function falharNoBloco(qual: number, erro: Error = new Error("ligação perdida")) {
  const original = repo.createAssetTrades.bind(repo);
  let chamada = 0;
  vi.spyOn(repo, "createAssetTrades").mockImplementation(async (...args) => {
    chamada += 1;
    if (chamada === qual) throw erro;
    return original(...args);
  });
}

beforeEach(() => {
  vi.restoreAllMocks();
  n += 1;
  ESPACO = `corretora-${n}`;
});

describe("importar movimentos em blocos", () => {
  it("grava por blocos e cria um ativo só", async () => {
    const espia = vi.spyOn(repo, "createAssetTrades");
    const r = await importar([grupo("Fundo Exemplo", Array.from({ length: 150 }, (_, i) => compra(i)))]);
    expect(r).toMatchObject({ assetsCreated: 1, tradesImported: 150, faltam: 0, falhou: false });
    expect(espia.mock.calls.map((c) => c[1].length)).toEqual([100, 50]);
    const [ativo] = await repo.listAssets(ESPACO);
    expect(ativo).toMatchObject({ name: "Fundo Exemplo", kind: "investimento", exchange: "XET" });
    expect((await repo.listAssetTrades(ESPACO))[0]).toMatchObject({
      assetId: ativo!.id,
      quantity: 2,
      unitPriceCents: 500,
      amountCents: 1000,
    });
  });

  it("falha a meio, conta certo, e repetir completa sem duplicar ativo nem movimentos", async () => {
    const groups = [
      grupo("Fundo Exemplo", Array.from({ length: 150 }, (_, i) => compra(i))),
      grupo("Outro Fundo", [compra(1), compra(2)]),
    ];
    falharNoBloco(2);
    const r = await importar(groups);
    expect(r).toMatchObject({ assetsCreated: 1, tradesImported: 100, faltam: 52, falhou: true });
    expect(await repo.listAssetTrades(ESPACO)).toHaveLength(100);

    // Do mesmo ecrã: os grupos continuam a dizer que o ativo não existe.
    vi.restoreAllMocks();
    const outra = await importar(groups);
    expect(outra).toMatchObject({
      assetsCreated: 1,
      tradesImported: 52,
      jaRegistados: 100,
      faltam: 0,
      falhou: false,
    });
    expect(await repo.listAssets(ESPACO)).toHaveLength(2);
    expect(await repo.listAssetTrades(ESPACO)).toHaveLength(152);
  });

  it("parcelas iguais entram todas, e nunca ficam partidas entre dois blocos", async () => {
    // Cinco parcelas iguais que, pela ordem do ficheiro, apanhavam o corte.
    const trades = [
      ...Array.from({ length: 98 }, (_, i) => compra(i)),
      ...Array.from({ length: 5 }, () => compra(98)),
    ];
    falharNoBloco(2);
    const r = await importar([grupo("Fundo Exemplo", trades)]);
    expect(r).toMatchObject({ tradesImported: 98, faltam: 5, falhou: true });

    vi.restoreAllMocks();
    await importar([grupo("Fundo Exemplo", trades)]);
    expect(await repo.listAssetTrades(ESPACO)).toHaveLength(103);
  });

  it("dois ficheiros com o mesmo produto novo dão um ativo, e o que se sobrepõe não duplica", async () => {
    const r = await importar([
      grupo("Fundo Exemplo", [compra(1), compra(2)]),
      grupo("Fundo Exemplo", [compra(2), compra(3)]),
    ]);
    expect(r).toMatchObject({ assetsCreated: 1, tradesImported: 3, jaRegistados: 1, faltam: 0 });
    expect(await repo.listAssets(ESPACO)).toHaveLength(1);
  });

  it("moeda estrangeira: converte, reconhece ao repetir, e sem câmbio fica de fora", async () => {
    const groups = [
      grupo("Ação Exemplo", [
        compra(1, { currency: "USD", fxRate: 1.25 }),
        compra(2, { currency: "USD", fxRate: null }),
      ]),
    ];
    const r = await importar(groups);
    expect(r).toMatchObject({ tradesImported: 1, skippedNoFx: 1, faltam: 0, falhou: false });
    expect((await repo.listAssetTrades(ESPACO))[0]).toMatchObject({
      amountCents: 800,
      originalAmountCents: 1000,
      currency: "USD",
      fxRate: 1.25,
    });
    expect(await importar(groups)).toMatchObject({ tradesImported: 0, jaRegistados: 1 });
  });

  it("sem conseguir ler o que lá está não grava nada, e di-lo", async () => {
    const groups = [grupo("Fundo Exemplo", [compra(1)])];
    await importar(groups);
    vi.spyOn(repo, "listAssetTrades").mockRejectedValueOnce(new Error("sem ligação"));
    expect(await importar(groups)).toMatchObject({ tradesImported: 0, faltam: 1, falhou: true });
    expect(await repo.listAssetTrades(ESPACO)).toHaveLength(1);
  });

  it("um bloco sem resposta fica por confirmar, não por entrar", async () => {
    falharNoBloco(1, new EscritaIncertaError("sem resposta"));
    const r = await importar([grupo("Fundo Exemplo", [compra(1), compra(2)])]);
    expect(r).toMatchObject({ tradesImported: 0, porConfirmar: 2, faltam: 0, falhou: true });
  });
});
