/**
 * O CSV abre-se no Excel, e o que lá vai escrito foi escrito por várias pessoas.
 */

import { describe, expect, it, vi } from "vitest";
import { MockRepository } from "@/lib/data/mock-repository";

const ESPACO = "casa-export";

vi.mock("@/lib/space", () => ({
  getSpaceContext: async () => ({
    space: { id: "casa-export" },
    members: [{ id: "m1", name: "Ana" }],
    viewerMemberId: "m1",
  }),
}));
vi.mock("@/lib/data", async () => {
  const { MockRepository: M } = await import("@/lib/data/mock-repository");
  const repo = new M();
  return { getRepository: () => repo };
});

async function linhaDe(description: string, amountCents = 1000) {
  const { GET } = await import("./route");
  const repo = new MockRepository();
  const e = await repo.createExpense({
    spaceId: ESPACO,
    description,
    amountCents,
    currency: "EUR",
    transactionDate: "2026-08-01",
    payerId: "m1",
    kind: "shared",
    split: { type: "EQUAL" },
    origin: "manual",
    ownerId: "m1",
    createdBy: "u1",
  });
  const linhas = (await (await GET()).text()).split("\r\n");
  await repo.softDeleteExpense(e.id, ESPACO, "u1");
  return linhas[1]!;
}

describe("exportar despesas", () => {
  it("uma descrição que parece uma fórmula sai como texto", async () => {
    for (const d of ["=1+1", "+1", "-1", "@SUM(A1)"]) {
      expect(await linhaDe(d)).toContain(`,'${d},`);
    }
  });

  it("uma descrição normal e um valor negativo ficam como estão", async () => {
    const linha = await linhaDe("Compras = pão", -500);
    expect(linha).toContain(",Compras = pão,");
    expect(linha).toContain('"-5,00"');
  });
});
