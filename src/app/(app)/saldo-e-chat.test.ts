/**
 * Os números do chat iguais aos das páginas, e quem conta para o saldo.
 *
 * O chat dividia as despesas por toda a gente do ambiente, incluindo quem só
 * submete, e dizia um saldo diferente do da página. E eliminar um participante
 * só olhava para o que ele pagou, e não para o que lhe calhou.
 */

import { beforeAll, describe, expect, it, vi } from "vitest";
import type { MockRepository } from "@/lib/data/mock-repository";
import { equalSplit, percentSplit, type Situacao } from "@/lib/domain";

const A = { id: "m1", name: "Ana", linkedUserId: "u1", role: "full" };
const B = { id: "m2", name: "Bruno", linkedUserId: null, role: "full" };
const S = { id: "m3", name: "Sara", linkedUserId: null, role: "submitter" };

const CTX = {
  user: { id: "u1", email: "ana@example.com", name: "Ana" },
  space: { id: "casa-sub", name: "Casa", plan: "full" },
  spaces: [{ id: "casa-sub", name: "Casa", plan: "full" }],
  members: [A, B, S],
  fullMembers: [A, B],
  viewerMemberId: "m1",
  viewerRole: "full",
  congelado: false,
};

const recebida: { situacao?: Situacao } = {};

vi.mock("@/lib/space", () => ({
  SPACE_COOKIE: "space",
  getSpaceContext: async () => CTX,
  getTargetSpace: async () => null,
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/session", () => ({ requireUser: async () => CTX.user }));
vi.mock("@/lib/services/conversa-service", () => ({
  conversaAvailable: () => true,
  limparHistorico: () => [],
  conversar: async (situacao: Situacao) => {
    recebida.situacao = situacao;
    return { reply: "ok", problem: null };
  },
}));
vi.mock("@/lib/data", async () => {
  const { MockRepository: M } = await import("@/lib/data/mock-repository");
  const repo = new M();
  return { getRepository: () => repo };
});

beforeAll(async () => {
  const { getRepository } = await import("@/lib/data");
  const repo = getRepository() as unknown as MockRepository;
  const base = {
    spaceId: CTX.space.id,
    currency: "EUR" as const,
    transactionDate: "2026-03-10",
    payerId: "m1",
    kind: "shared" as const,
    origin: "manual" as const,
    status: "confirmed" as const,
    ownerId: "m1",
    createdBy: "u1",
  };
  await repo.createExpense({ ...base, description: "Jantar", amountCents: 9_000, split: equalSplit() });
  await repo.createExpense({
    ...base,
    description: "Só do Bruno",
    amountCents: 1_000,
    split: percentSplit({ m1: 0, m2: 100 }),
  });
});

describe("quem conta para o saldo", () => {
  it("o chat diz o mesmo saldo que a página", async () => {
    const { conversarAction } = await import("./actions/conversa");
    const fd = new FormData();
    fd.set("pergunta", "Quem me deve?");
    await conversarAction({}, fd);
    // 45 € do jantar mais 10 €. A dividir por três davam 70 € e a Sara a dever.
    expect(recebida.situacao!.saldos).toEqual([
      { nome: "Ana", netCents: 5_500 },
      { nome: "Bruno", netCents: -5_500 },
    ]);
  });

  it("o rendimento mensal do chat é o de um mês, e não a soma do ano", async () => {
    const { getRepository } = await import("@/lib/data");
    for (const mes of ["01", "02", "03"]) {
      await getRepository().createIncome({
        spaceId: CTX.space.id,
        kind: "salario",
        description: "Ordenado",
        amountCents: 150_000,
        date: `2026-${mes}-28`,
        recurring: true,
        ownerId: "u1",
        createdBy: "u1",
      } as Parameters<ReturnType<typeof getRepository>["createIncome"]>[0]);
    }
    // Uma renda escrita uma vez só continua a contar por inteiro.
    await getRepository().createIncome({
      spaceId: CTX.space.id,
      kind: "renda",
      description: "Garagem",
      amountCents: 8_000,
      date: "2026-01-05",
      recurring: true,
    } as Parameters<ReturnType<typeof getRepository>["createIncome"]>[0]);
    const { conversarAction } = await import("./actions/conversa");
    const fd = new FormData();
    fd.set("pergunta", "Quanto poupo?");
    await conversarAction({}, fd);
    // Um ordenado de 1500 € e a garagem a 80 €. Dizia 4580 € por mês.
    expect(recebida.situacao!.monthlyIncomeCents).toBe(158_000);
  });

  it("não deixa eliminar quem tem uma parte escrita numa despesa que outro pagou", async () => {
    const { deleteMemberAction } = await import("./actions/participantes");
    const fd = new FormData();
    fd.set("id", "m2");
    expect((await deleteMemberAction({}, fd)).error).toMatch(/Tem despesas/);
  });
});
