/**
 * Uma recorrência que não se conseguiu gravar não pode ser dada como gerada.
 *
 * A próxima data avançava sempre, mesmo quando a gravação falhava por a base de
 * dados não responder: a renda desse mês nunca mais era criada, e o saldo
 * ficava a menos sem aviso nenhum.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import type { MockRepository } from "@/lib/data/mock-repository";

vi.mock("@/lib/data", async () => {
  const { MockRepository: M } = await import("@/lib/data/mock-repository");
  const repo = new M();
  return { getRepository: () => repo };
});

let n = 0;

async function comRenda(endDate: string | null = null, nextDate = "2026-01-05") {
  const { getRepository } = await import("@/lib/data");
  const repo = getRepository() as unknown as MockRepository;
  const spaceId = `casa-recorrente-${(n += 1)}`;
  const t = await repo.createRecurring({
    spaceId,
    description: "Renda",
    payerId: "m1",
    kind: "shared",
    split: { type: "EQUAL" },
    amountCents: 70_000,
    valueType: "fixed",
    frequency: "monthly",
    nextDate,
    anchorDay: Number(nextDate.slice(8)),
    endDate,
  });
  const datas = async () =>
    (await repo.listExpenses({ spaceId, viewerId: "m1" })).map((e) => e.transactionDate).sort();
  return { repo, spaceId, t, datas };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("generateDueRecurring", () => {
  it("visita a visita, a renda de dia 31 não fica presa ao 28", async () => {
    const { generateDueRecurring } = await import("./recurring-service");
    const { spaceId, datas } = await comRenda(null, "2026-01-31");
    for (const hoje of ["2026-01-31", "2026-03-01", "2026-04-02"]) {
      await generateDueRecurring(spaceId, hoje);
    }
    expect(await datas()).toEqual(["2026-01-31", "2026-02-28", "2026-03-31"]);
  });

  it("volta a tentar a ocorrência que falhou, sem duplicar as outras", async () => {
    const { repo, spaceId, t, datas } = await comRenda("2026-03-20");
    const { generateDueRecurring } = await import("./recurring-service");
    const original = repo.createExpense.bind(repo);
    vi.spyOn(repo, "createExpense").mockImplementation(async (e) => {
      if (e.transactionDate === "2026-02-05") throw new Error("fetch failed");
      return original(e);
    });

    expect(await generateDueRecurring(spaceId, "2026-04-10")).toBe(2);
    expect(await datas()).toEqual(["2026-01-05", "2026-03-05"]);
    expect(await repo.getRecurring(t.id, spaceId)).toMatchObject({
      nextDate: "2026-02-05",
      status: "active",
    });

    vi.restoreAllMocks();
    expect(await generateDueRecurring(spaceId, "2026-04-10")).toBe(1);
    expect(await datas()).toEqual(["2026-01-05", "2026-02-05", "2026-03-05"]);
    expect(await repo.getRecurring(t.id, spaceId)).toMatchObject({
      nextDate: "2026-04-05",
      status: "paused",
    });
  });

  it("uma colisão com outra visita ao mesmo tempo não conta como falha", async () => {
    const { repo, spaceId, t } = await comRenda();
    const { generateDueRecurring } = await import("./recurring-service");
    const original = repo.createExpense.bind(repo);
    // A outra visita gravou entre a pergunta e a nossa escrita.
    vi.spyOn(repo, "createExpense").mockImplementation(async (e) => {
      await original(e);
      throw new Error("duplicate key value violates unique constraint");
    });
    await generateDueRecurring(spaceId, "2026-01-10");
    expect((await repo.getRecurring(t.id, spaceId))!.nextDate).toBe("2026-02-05");
  });

  it("no verão, à meia-noite e meia do dia 5, a renda do dia 5 já entra", async () => {
    const { repo, spaceId, t, datas } = await comRenda();
    await repo.updateRecurring(t.id, spaceId, { nextDate: "2026-07-05" });
    vi.useFakeTimers({ now: new Date("2026-07-04T23:30:00Z"), toFake: ["Date"] });
    const { generateDueRecurring } = await import("./recurring-service");
    await generateDueRecurring(spaceId);
    expect(await datas()).toEqual(["2026-07-05"]);
  });
});
