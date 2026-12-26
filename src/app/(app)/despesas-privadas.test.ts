/**
 * Uma despesa pessoal é de uma pessoa, também para quem escreve.
 *
 * As leituras já escondiam as pessoais dos outros; as escritas só confirmavam o
 * ambiente. O contexto aqui é o verdadeiro (`lib/space`), com o repositório de
 * mentira por baixo: só a sessão é que é fingida.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { MockRepository } from "@/lib/data/mock-repository";
import type { Member, Space } from "@/lib/data";

const sessao = vi.hoisted(() => ({
  user: { id: "u-ana", name: "Ana", email: "ana@exemplo.pt" },
  espaco: "",
}));

vi.mock("@/lib/session", () => ({ requireUser: async () => sessao.user }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/headers", () => ({
  cookies: () => ({ get: () => ({ value: sessao.espaco }), set: () => {} }),
}));
vi.mock("next/navigation", () => ({
  redirect: () => {
    throw new Error("REDIRECT");
  },
}));
vi.mock("@/lib/data", async () => {
  const { MockRepository: M } = await import("@/lib/data/mock-repository");
  const repo = new M();
  return { getRepository: () => repo };
});

const repo = new MockRepository();
let casa: Space;
let ana: Member;
let rui: Member;

function form(campos: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  return f;
}

/** Uma despesa pessoal do Rui. Quem está a pedir é sempre a Ana. */
async function doRui(extra: { visibleToPartner?: boolean; status?: "pending" } = {}) {
  return repo.createExpense({
    spaceId: casa.id,
    description: "Prenda surpresa",
    amountCents: 5000,
    currency: "EUR",
    transactionDate: "2026-08-01",
    payerId: rui.id,
    kind: "personal",
    split: { type: "EQUAL" },
    origin: "manual",
    ownerId: rui.id,
    createdBy: "u-rui",
    ...extra,
  });
}

const comoORuiAVe = (id: string) => repo.getExpense(id, casa.id, rui.id);

const edicao = (id: string, extra: Record<string, string> = {}) =>
  form({
    id,
    description: "Mudada",
    amount: "1",
    transactionDate: "2026-08-02",
    payerId: ana.id,
    kind: "personal",
    ...extra,
  });

beforeEach(async () => {
  casa = await repo.createSpace({
    name: "Casa",
    createdBy: "u-ana",
    plan: "full",
    members: [
      { name: "Ana", linkedUserId: "u-ana" },
      { name: "Rui", linkedUserId: "u-rui" },
    ],
  });
  const membros = await repo.listMembers(casa.id);
  ana = membros.find((m) => m.name === "Ana")!;
  rui = membros.find((m) => m.name === "Rui")!;
  sessao.espaco = casa.id;
});

describe("a despesa pessoal que o dono não partilhou", () => {
  it("não se edita", async () => {
    const { updateExpenseAction } = await import("./actions/despesas");
    const e = await doRui();
    const r = await updateExpenseAction({}, edicao(e.id));
    expect(r.error).toBe("Despesa não encontrada.");
    expect(await comoORuiAVe(e.id)).toMatchObject({
      description: "Prenda surpresa",
      ownerId: rui.id,
    });
  });

  it("não se apaga", async () => {
    const { deleteExpenseAction } = await import("./actions/despesas");
    const e = await doRui();
    await deleteExpenseAction(form({ id: e.id }));
    expect((await comoORuiAVe(e.id))?.deletedAt ?? null).toBeNull();
  });

  it("não se rejeita nem se confirma com outro valor", async () => {
    const { rejectExpenseAction } = await import("./actions/despesas");
    const { confirmRecurringExpenseAction } = await import("./actions/recorrentes");
    const e = await doRui({ status: "pending" });
    await rejectExpenseAction(form({ id: e.id }));
    const r = await confirmRecurringExpenseAction({}, form({ id: e.id, amount: "1" }));
    expect(r.error).toBe("Despesa não encontrada.");
    const depois = await comoORuiAVe(e.id);
    expect(depois).toMatchObject({ amountCents: 5000, status: "pending" });
    expect(depois?.approvalStatus ?? null).toBeNull();
  });
});

describe("a despesa pessoal que o dono tornou visível", () => {
  it("continua a ser do dono, e visível, depois de outra pessoa a corrigir", async () => {
    const { updateExpenseAction } = await import("./actions/despesas");
    const e = await doRui({ visibleToPartner: true });
    await expect(updateExpenseAction({}, edicao(e.id))).rejects.toThrow("REDIRECT");
    expect(await comoORuiAVe(e.id)).toMatchObject({
      description: "Mudada",
      ownerId: rui.id,
      visibleToPartner: true,
    });
  });
});

describe("a aprovação", () => {
  const partilhada = (approvalStatus: "pending" | null) =>
    repo.createExpense({
      spaceId: casa.id,
      description: "Compras",
      amountCents: 2000,
      currency: "EUR",
      transactionDate: "2026-08-01",
      payerId: rui.id,
      kind: "shared",
      split: { type: "EQUAL" },
      origin: "manual",
      ownerId: rui.id,
      createdBy: "u-rui",
      approvalStatus,
    });

  it("rejeita o que está à espera", async () => {
    const { rejectExpenseAction } = await import("./actions/despesas");
    const e = await partilhada("pending");
    await rejectExpenseAction(form({ id: e.id }));
    expect((await comoORuiAVe(e.id))?.approvalStatus).toBe("rejected");
  });

  it("não tira do saldo uma despesa que nunca foi submetida", async () => {
    const { rejectExpenseAction } = await import("./actions/despesas");
    const e = await partilhada(null);
    await rejectExpenseAction(form({ id: e.id }));
    expect((await comoORuiAVe(e.id))?.approvalStatus ?? null).toBeNull();
  });
});
