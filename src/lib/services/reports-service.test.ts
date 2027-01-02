/**
 * "A tua parte" dos relatórios tem de ser a que o saldo cobra.
 *
 * Eram duas contas: a dos relatórios dividia as partes iguais por toda a gente
 * do ambiente, incluindo quem ainda não tinha entrado à data da despesa e quem
 * só submete.
 */

import { describe, expect, it, vi } from "vitest";
import type { MockRepository } from "@/lib/data/mock-repository";
import type { Member } from "@/lib/data";
import { equalSplit, percentSplit, type Split } from "@/lib/domain";

vi.mock("@/lib/data", async () => {
  const { MockRepository: M } = await import("@/lib/data/mock-repository");
  const repo = new M();
  return { getRepository: () => repo };
});

const { getRepository } = await import("@/lib/data");
const { getSpaceReport } = await import("./reports-service");
const { getSpaceBalance } = await import("./balance-service");
const repo = getRepository() as unknown as MockRepository;

const pessoa = (id: string, extra: Partial<Member> = {}): Member =>
  ({ id, name: id, role: "full", participatesFrom: null, ...extra }) as Member;

async function gasta(spaceId: string, transactionDate: string, amountCents: number, payerId: string, split: Split = equalSplit()) {
  await repo.createExpense({
    spaceId,
    description: `Despesa de ${transactionDate}`,
    amountCents,
    currency: "EUR",
    transactionDate,
    payerId,
    kind: "shared",
    split,
    origin: "manual",
    status: "confirmed",
    ownerId: payerId,
    createdBy: "u1",
  });
}

describe("a tua parte", () => {
  const membros = [
    pessoa("ana"),
    pessoa("bruno"),
    pessoa("carla", { participatesFrom: "2026-06-01" }),
    pessoa("sara", { role: "submitter" }),
  ];

  it("não cobra a quem ainda não tinha entrado, nem a quem só submete", async () => {
    await gasta("casa-parte", "2026-03-10", 9_000, "ana");
    await gasta("casa-parte", "2026-07-10", 9_000, "ana");
    const parte = async (id: string) =>
      (await getSpaceReport("casa-parte", id, membros, [], "tudo")).myShareCents;
    // Março divide-se por dois e julho por três. Dividia-se tudo por quatro: 45 € a cada um.
    expect(await parte("ana")).toBe(7_500);
    expect(await parte("carla")).toBe(3_000);
    expect(await parte("sara")).toBe(0);
  });

  it("é o que cada um pagou menos o que lhe é devido no saldo", async () => {
    const S = "casa-bate";
    await gasta(S, "2026-01-05", 10_001, "ana");
    await gasta(S, "2026-06-01", 7_003, "bruno");
    await gasta(S, "2026-06-20", -2_501, "carla");
    await gasta(S, "2026-02-01", 5_555, "bruno", percentSplit({ ana: 70, bruno: 30 }));
    const pagou: Record<string, number> = { ana: 10_001, bruno: 7_003 + 5_555, carla: -2_501 };
    const { balance } = await getSpaceBalance(S, membros, "ana");
    for (const id of ["ana", "bruno", "carla"]) {
      const { myShareCents } = await getSpaceReport(S, id, membros, [], "tudo");
      expect(myShareCents, id).toBe(pagou[id]! - balance.netByUser[id]!);
    }
  });
});

describe("sem categoria", () => {
  it("não se junta à categoria Outros, nem tem dois nomes na mesma página", async () => {
    const membros = [pessoa("ana"), pessoa("bruno")];
    await gasta("casa-outros", "2026-07-10", 5_000, "ana");
    const outros = [{ id: "outros", name: "Outros", color: "#64748b", icon: "📦" }];
    const r = await getSpaceReport("casa-outros", "ana", membros, outros, "tudo");
    expect(r.byCategory.map((c) => c.label)).toEqual(["Sem categoria"]);
    expect(r.categoryAverages.rows.map((c) => c.label)).toEqual(["Sem categoria"]);
    expect(r.comparison?.categories.map((c) => c.label)).toEqual(["Sem categoria"]);
  });
});
