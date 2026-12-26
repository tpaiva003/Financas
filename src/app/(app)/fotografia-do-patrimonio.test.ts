/**
 * A fotografia tirada depois de um movimento tem de ser a da página.
 *
 * As duas gravam a mesma linha do dia. A da página aplicava os desdobramentos e
 * estimava os imóveis sem valor escrito; a do movimento não fazia nenhuma das
 * duas, e o histórico ficava com dez vezes menos ações ou sem a casa.
 */

import { describe, expect, it, vi } from "vitest";
import type { MockRepository } from "@/lib/data/mock-repository";

vi.mock("@/lib/data", async () => {
  const { MockRepository: M } = await import("@/lib/data/mock-repository");
  const repo = new M();
  return { getRepository: () => repo };
});

vi.mock("@/lib/services/imovel-service", () => ({
  estimarValoresDeImoveis: async (bens: { id: string; kind: string }[]) =>
    new Map(bens.filter((b) => b.kind === "imovel").map((b) => [b.id, { valueCents: 20_000_000 }])),
  indicesDeImoveis: async () => new Map(),
}));

const ESPACO = "casa-fotografia";

describe("fotografarDepoisDoMovimento", () => {
  it("conta os desdobramentos e a casa sem valor escrito", async () => {
    const { getRepository } = await import("@/lib/data");
    const repo = getRepository() as unknown as MockRepository;
    const acao = await repo.createAsset({
      spaceId: ESPACO,
      name: "Desdobrada 10:1",
      kind: "investimento",
      quantity: null,
      unitPriceCents: 130,
    });
    await repo.createAssetTrade({
      spaceId: ESPACO,
      assetId: acao.id,
      date: "2026-01-10",
      kind: "compra",
      quantity: 100,
      unitPriceCents: 1_000,
      amountCents: 100_000,
      notes: null,
    });
    await repo.createAssetSplit({ spaceId: ESPACO, assetId: acao.id, date: "2026-02-01", ratio: 10 });
    await repo.createAsset({ spaceId: ESPACO, name: "Casa", kind: "imovel", valueCents: null });

    const { fotografarDepoisDoMovimento } = await import("./actions/_partilhado");
    await fotografarDepoisDoMovimento(ESPACO);

    // 1000 ações a 1,30 € e a casa a 200 000 €. Dava 130 € e casa nenhuma.
    const [foto] = await repo.listNetWorthSnapshots(ESPACO);
    expect(foto!.netCents).toBe(130_000 + 20_000_000);
  });
});
