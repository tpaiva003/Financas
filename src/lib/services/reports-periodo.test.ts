/** Que meses entram num relatório, nos dias em que o calendário engana. */

import { afterEach, describe, expect, it, vi } from "vitest";
import type { MockRepository } from "@/lib/data/mock-repository";
import type { Member } from "@/lib/data";
import { equalSplit } from "@/lib/domain";

vi.mock("@/lib/data", async () => {
  const { MockRepository: M } = await import("@/lib/data/mock-repository");
  const repo = new M();
  return { getRepository: () => repo };
});

const { getRepository } = await import("@/lib/data");
const { getSpaceReport } = await import("./reports-service");
const repo = getRepository() as unknown as MockRepository;

afterEach(() => vi.useRealTimers());

const ana = { id: "ana", name: "Ana", role: "full" } as Member;

async function gasta(spaceId: string, transactionDate: string) {
  await repo.createExpense({
    spaceId,
    description: "Compras",
    amountCents: 1_000,
    currency: "EUR",
    transactionDate,
    payerId: "ana",
    kind: "shared",
    split: equalSplit(),
    origin: "manual",
    status: "confirmed",
    ownerId: "ana",
    createdBy: "u1",
  });
}

describe("os meses do relatório", () => {
  it("num dia 31, três meses são três meses", async () => {
    vi.useFakeTimers({ now: new Date("2026-08-31T12:00:00Z"), toFake: ["Date"] });
    await gasta("casa-31", "2026-06-15");
    // Dois meses antes de 31/08 era "31 de junho", que virava 1 de julho.
    const r = await getSpaceReport("casa-31", "ana", [ana], [], "3m");
    expect(r.totalCents).toBe(1_000);
  });

  it("à meia-noite e meia de 1 de julho já é julho", async () => {
    vi.useFakeTimers({ now: new Date("2026-06-30T23:30:00Z"), toFake: ["Date"] });
    await gasta("casa-meia-noite", "2026-04-30");
    const r = await getSpaceReport("casa-meia-noite", "ana", [ana], [], "3m");
    expect(r.totalCents).toBe(0);
  });
});
