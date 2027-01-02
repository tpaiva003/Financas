/**
 * O que uma action aceita de um formulário, contra o contexto verdadeiro.
 *
 * As consultas do repositório já filtram pelo ambiente. O que se guarda aqui é
 * a camada de cima: os ids que vêm no pedido e ficam GRAVADOS como referência,
 * e o papel da pessoa em cada um dos ambientes que a action toca. Só a sessão é
 * fingida; o `lib/space` é o de produção.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { MockRepository } from "@/lib/data/mock-repository";
import type { Member, Space } from "@/lib/data";
import type { Situacao } from "@/lib/domain";

const sessao = vi.hoisted(() => ({
  user: { id: "", name: "Ana", email: "ana@exemplo.pt" },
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
/** O que chegaria ao modelo. Aqui não há serviço nenhum do outro lado. */
const chat = vi.hoisted(() => ({ situacao: null as Situacao | null }));
vi.mock("@/lib/services/conversa-service", () => ({
  conversaAvailable: () => true,
  limparHistorico: () => [],
  conversar: async (situacao: Situacao) => {
    chat.situacao = situacao;
    return { reply: "Está bem.", problem: null };
  },
}));
vi.mock("@/lib/data", async () => {
  const { MockRepository: M } = await import("@/lib/data/mock-repository");
  const repo = new M();
  return { getRepository: () => repo };
});

const repo = new MockRepository();
let n = 0;
let casa: Space;
let ana: Member;
let rui: Member;

function form(campos: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  return f;
}

/** Um ambiente com os participantes dados, e eles pela mesma ordem. */
async function ambiente(nome: string, contas: (string | null)[]) {
  const space = await repo.createSpace({
    name: nome,
    createdBy: "u-teste",
    plan: "full",
    members: contas.map((linkedUserId, i) => ({ name: `${nome} ${i}`, linkedUserId })),
  });
  const lidos = await repo.listMembers(space.id);
  return { space, membros: contas.map((_, i) => lidos.find((m) => m.name === `${nome} ${i}`)!) };
}

beforeEach(async () => {
  // Contas novas em cada teste: o repositório de mentira é um só.
  n += 1;
  sessao.user = { id: `u-ana-${n}`, name: "Ana", email: `ana${n}@exemplo.pt` };
  const { space, membros } = await ambiente("Casa", [sessao.user.id, `u-rui-${n}`]);
  casa = space;
  ana = membros[0]!;
  rui = membros[1]!;
  sessao.espaco = casa.id;
});

describe("a categoria que vem do formulário", () => {
  const despesa = (categoryId: string) =>
    form({
      description: "Compras",
      amount: "10",
      transactionDate: "2026-08-01",
      payerId: ana.id,
      kind: "shared",
      categoryId,
    });
  const recorrente = (categoryId: string) =>
    form({ description: "Renda", amount: "10", nextDate: "2026-08-01", payerId: ana.id, categoryId });

  async function categoriaDeOutros() {
    const { space } = await ambiente("Outros", ["u-outros"]);
    return repo.createCategory({ spaceId: space.id, name: "Deles", color: "#000000" });
  }

  it("de outro ambiente não entra numa despesa, nova ou corrigida", async () => {
    const { createExpenseAction, updateExpenseAction } = await import("./actions/despesas");
    const alheia = await categoriaDeOutros();
    expect((await createExpenseAction({}, despesa(alheia.id))).error).toBe("Categoria inválida.");

    await expect(createExpenseAction({}, despesa(""))).rejects.toThrow("REDIRECT");
    const [e] = await repo.listExpenses({ spaceId: casa.id, viewerId: ana.id });
    const f = despesa(alheia.id);
    f.set("id", e!.id);
    expect((await updateExpenseAction({}, f)).error).toBe("Categoria inválida.");
  });

  it("de outro ambiente não entra numa recorrente, nova ou corrigida", async () => {
    const { createRecurringAction, updateRecurringAction } = await import("./actions/recorrentes");
    const alheia = await categoriaDeOutros();
    expect((await createRecurringAction({}, recorrente(alheia.id))).error).toBe("Categoria inválida.");

    expect((await createRecurringAction({}, recorrente(""))).ok).toBe(true);
    const [r] = await repo.listRecurring(casa.id);
    const f = recorrente(alheia.id);
    f.set("id", r!.id);
    expect((await updateRecurringAction({}, f)).error).toBe("Categoria inválida.");
  });

  it("de outro ambiente não dá uma meta; a do próprio dá", async () => {
    const { saveSpendingGoalAction } = await import("./actions/categorias");
    const alheia = await categoriaDeOutros();
    await saveSpendingGoalAction(form({ categoryId: alheia.id, amount: "50" }));
    expect(await repo.listSpendingGoals(casa.id)).toHaveLength(0);

    const minha = await repo.createCategory({ spaceId: casa.id, name: "Minha", color: "#000000" });
    await saveSpendingGoalAction(form({ categoryId: minha.id, amount: "50" }));
    expect(await repo.listSpendingGoals(casa.id)).toHaveLength(1);
  });

  it("as padrão e as do próprio ambiente entram", async () => {
    const { createExpenseAction } = await import("./actions/despesas");
    const minha = await repo.createCategory({ spaceId: casa.id, name: "Minha", color: "#000000" });
    const padrao = (await repo.listCategories(casa.id)).find((c) => !c.spaceId)!;
    for (const c of [minha, padrao]) {
      await expect(createExpenseAction({}, despesa(c.id))).rejects.toThrow("REDIRECT");
    }
  });
});

describe("tirar o acesso de submissão", () => {
  async function comSubmissor() {
    const conta = { id: `u-sub-${n}`, name: "Sub", email: `sub${n}@exemplo.pt` };
    await repo.createAppUser(conta);
    const m = await repo.addMember({ spaceId: casa.id, name: "Sub", linkedUserId: conta.id });
    await repo.updateMember(m.id, casa.id, { role: "submitter" });
    return { conta, membro: m };
  }
  const lido = async (id: string) => (await repo.listMembers(casa.id)).find((m) => m.id === id);

  it("apaga a conta que só servia para aqui", async () => {
    const { revokeSubmitterAction } = await import("./actions/participantes");
    const { conta, membro } = await comSubmissor();
    await revokeSubmitterAction(form({ memberId: membro.id }));
    expect(await repo.getAppUserByEmail(conta.email)).toBeNull();
    expect((await lido(membro.id))?.linkedUserId).toBeNull();
  });

  it("não apaga a conta de quem também está noutro ambiente", async () => {
    const { revokeSubmitterAction } = await import("./actions/participantes");
    const { conta, membro } = await comSubmissor();
    await ambiente("Viagem", [conta.id]);
    await revokeSubmitterAction(form({ memberId: membro.id }));
    expect(await repo.getAppUserByEmail(conta.email)).not.toBeNull();
    expect((await lido(membro.id))?.linkedUserId).toBeNull();
  });

  it("um participante com acesso próprio não passa para a conta de outra pessoa", async () => {
    const { linkMemberAccountAction } = await import("./actions/participantes");
    const { conta, membro } = await comSubmissor();
    // Alguém que a Ana conhece de outro ambiente, e que não está neste.
    const outra = { id: `u-eva-${n}`, name: "Eva", email: `eva${n}@exemplo.pt` };
    await repo.createAppUser(outra);
    await ambiente("Viagem", [sessao.user.id, outra.id]);
    const r = await linkMemberAccountAction({}, form({ memberId: membro.id, userId: outra.id }));
    expect(r.error).toMatch(/usa Revogar/);
    expect((await lido(membro.id))?.linkedUserId).toBe(conta.id);
  });
});

describe("os acertos são entre quem participa no saldo", () => {
  it("quem só submete não paga nem recebe um acerto", async () => {
    const { createSettlementAction } = await import("./actions/acertos");
    const sub = await repo.addMember({ spaceId: casa.id, name: "Sub", linkedUserId: `u-sub-${n}` });
    await repo.updateMember(sub.id, casa.id, { role: "submitter" });
    const r = await createSettlementAction(
      {},
      form({ fromUserId: sub.id, toUserId: ana.id, amount: "10", date: "2026-08-01" }),
    );
    expect(r.error).toBe("Participante inválido.");
    expect(await repo.listSettlements(casa.id)).toHaveLength(0);
  });

  it("o saldo não se transfere para cima de quem, no destino, só submete", async () => {
    const { transferBalanceToSpaceAction } = await import("./actions/acertos");
    await repo.createExpense({
      spaceId: casa.id,
      description: "Jantar",
      amountCents: 4000,
      currency: "EUR",
      transactionDate: "2026-08-01",
      payerId: ana.id,
      kind: "shared",
      split: { type: "EQUAL" },
      origin: "manual",
      ownerId: ana.id,
      createdBy: sessao.user.id,
    });
    const { space, membros } = await ambiente("Viagem", [sessao.user.id, rui.linkedUserId!]);
    await repo.updateMember(membros[1]!.id, space.id, { role: "submitter" });

    const r = await transferBalanceToSpaceAction({}, form({ targetSpaceId: space.id }));
    expect(r.error).toMatch(/não tem os mesmos participantes/);
    expect(await repo.listExpenses({ spaceId: space.id, viewerId: membros[0]!.id })).toHaveLength(0);
  });
});

describe("o resumo que o chat recebe", () => {
  it("traz os outros ambientes onde se é pleno, e não aqueles onde só se submete", async () => {
    const { conversarAction } = await import("./actions/conversa");
    await ambiente("Empresa", [sessao.user.id]);
    const { space, membros } = await ambiente("Pais", [sessao.user.id, "u-pais"]);
    await repo.updateMember(membros[0]!.id, space.id, { role: "submitter" });

    const r = await conversarAction({}, form({ pergunta: "Quanto há em cada ambiente?" }));
    expect(r.ok).toBe(true);
    expect(chat.situacao?.outrosAmbientes?.map((o) => o.nome)).toEqual(["Empresa"]);
  });

  it("diz o mesmo saldo que o ecrã: quem só submete não divide", async () => {
    const { conversarAction } = await import("./actions/conversa");
    const sub = await repo.addMember({ spaceId: casa.id, name: "Sub", linkedUserId: `u-sub-${n}` });
    await repo.updateMember(sub.id, casa.id, { role: "submitter" });
    await repo.createExpense({
      spaceId: casa.id,
      description: "Jantar",
      amountCents: 3000,
      currency: "EUR",
      transactionDate: "2026-08-01",
      payerId: ana.id,
      kind: "shared",
      split: { type: "EQUAL" },
      origin: "manual",
      ownerId: ana.id,
      createdBy: sessao.user.id,
    });
    await conversarAction({}, form({ pergunta: "Quem me deve?" }));
    expect(chat.situacao?.acertos).toEqual([{ de: rui.name, para: ana.name, cents: 1500 }]);
  });
});

describe("quem desliga a conta de quem", () => {
  // Fixado à partida: o repositório de mentira devolve o objeto vivo, e depois
  // de desligar a conta o `rui` já não a sabe.
  let contaDoRui: string;
  beforeEach(() => {
    contaDoRui = rui.linkedUserId!;
  });
  const lido = async (id: string) => (await repo.listMembers(casa.id)).find((m) => m.id === id);
  const pessoal = (dono: Member, autor: string, visibleToPartner = false) =>
    repo.createExpense({
      spaceId: casa.id,
      description: "Só minha",
      amountCents: 1000,
      currency: "EUR",
      transactionDate: "2026-08-01",
      payerId: dono.id,
      kind: "personal",
      split: { type: "SOLE", memberId: dono.id } as never,
      origin: "manual",
      ownerId: dono.id,
      visibleToPartner,
      createdBy: autor,
    });
  async function conhecida(nome: string) {
    const conta = { id: `u-${nome}-${n}`, name: nome, email: `${nome}${n}@exemplo.pt` };
    await repo.createAppUser(conta);
    await ambiente("Viagem", [sessao.user.id, conta.id]);
    return conta;
  }

  it("associar contas não serve para desligar nem trocar a de outra pessoa", async () => {
    const { linkMemberAccountAction } = await import("./actions/participantes");
    const eva = await conhecida("eva");
    for (const userId of ["", eva.id]) {
      const r = await linkMemberAccountAction({}, form({ memberId: rui.id, userId }));
      expect(r.error).toBeTruthy();
      expect((await lido(rui.id))?.linkedUserId).toBe(contaDoRui);
    }
  });

  it("retirar o acesso guarda o lugar: só a mesma conta volta a entrar", async () => {
    const { linkMemberAccountAction, grantSubmitterAction, removeMemberAccessAction } = await import(
      "./actions/participantes"
    );
    await pessoal(rui, contaDoRui);
    await repo.createAppUser({ id: contaDoRui, name: "Rui", email: `rui${n}@exemplo.pt` });
    await ambiente("Viagem", [sessao.user.id, contaDoRui]);
    const eva = await conhecida("eva");

    expect((await removeMemberAccessAction({}, form({ memberId: rui.id }))).ok).toBe(true);
    expect((await lido(rui.id))?.linkedUserId).toBeNull();

    expect((await linkMemberAccountAction({}, form({ memberId: rui.id, userId: eva.id }))).error).toMatch(/pessoais/);
    expect(
      (await grantSubmitterAction({}, form({ memberId: rui.id, email: `nova${n}@exemplo.pt` }))).error,
    ).toMatch(/pessoais/);
    expect((await lido(rui.id))?.linkedUserId).toBeNull();

    expect((await linkMemberAccountAction({}, form({ memberId: rui.id, userId: contaDoRui }))).ok).toBe(true);
  });

  it("sem pessoais escondidas, o lugar pode passar a outra conta", async () => {
    const { linkMemberAccountAction, removeMemberAccessAction } = await import("./actions/participantes");
    await pessoal(rui, contaDoRui, true);
    const eva = await conhecida("eva");
    await removeMemberAccessAction({}, form({ memberId: rui.id }));
    expect((await linkMemberAccountAction({}, form({ memberId: rui.id, userId: eva.id }))).ok).toBe(true);
  });

  it("quem sai desliga-se a si; a última pessoa com acesso não sai", async () => {
    const { leaveSpaceAction, removeMemberAccessAction } = await import("./actions/participantes");
    expect((await removeMemberAccessAction({}, form({ memberId: ana.id }))).error).toMatch(/Sair/);
    await expect(leaveSpaceAction({}, form({ memberId: rui.id }))).rejects.toThrow("REDIRECT");
    // O memberId do pedido não conta: saiu a Ana, o Rui ficou.
    expect((await lido(ana.id))?.linkedUserId).toBeNull();
    expect((await lido(rui.id))?.linkedUserId).toBe(contaDoRui);

    const { space, membros } = await ambiente("Sozinha", [sessao.user.id, null]);
    sessao.espaco = space.id;
    expect((await leaveSpaceAction({}, form({}))).error).toMatch(/única pessoa/);
    expect((await repo.listMembers(space.id)).find((m) => m.id === membros[0]!.id)?.linkedUserId).toBe(
      sessao.user.id,
    );
  });
});

describe("anular um lote é de quem o importou", () => {
  it.each([["de outra pessoa", "u-rui"], ["sem autor", null], ["meu", "eu"]])("%s", async (_t, autor) => {
    const { undoImportBatchAction } = await import("./actions/importacao");
    const createdBy = autor === "eu" ? sessao.user.id : autor;
    const lote = await repo.createImportBatch({
      spaceId: casa.id, source: "activo", rowCount: 1, importedCount: 1, duplicateCount: 0, createdBy,
    });
    await repo.createExpense({
      spaceId: casa.id, description: "Café", amountCents: 100, currency: "EUR",
      transactionDate: "2026-08-01", payerId: ana.id, kind: "shared", split: { type: "EQUAL" },
      origin: "import", ownerId: ana.id, createdBy: createdBy ?? "antigo", importBatchId: lote.id,
    });
    await undoImportBatchAction(form({ id: lote.id, spaceId: casa.id }));
    const ficou = autor === "eu" ? 0 : 1;
    expect(await repo.listExpenses({ spaceId: casa.id, viewerId: ana.id })).toHaveLength(ficou);
    expect(await repo.listImportBatches(casa.id)).toHaveLength(ficou);
  });
});

describe("dinheiro e dia nas recorrentes e nos movimentos", () => {
  it("editar o nome em fevereiro não esquece o dia 31; mudar a data muda-o", async () => {
    const { createRecurringAction, updateRecurringAction, recurringOpAction } = await import(
      "./actions/recorrentes"
    );
    const campos = { description: "Renda", amount: "1.500", payerId: ana.id };
    await createRecurringAction({}, form({ ...campos, nextDate: "2026-01-31" }));
    const ler = async () => (await repo.listRecurring(casa.id))[0]!;
    const { id, amountCents } = await ler();
    expect(amountCents).toBe(150000);

    await recurringOpAction(form({ id, op: "skip" }));
    expect((await ler()).nextDate).toBe("2026-02-28");
    await updateRecurringAction({}, form({ ...campos, id, description: "Renda nova", nextDate: "2026-02-28" }));
    await recurringOpAction(form({ id, op: "skip" }));
    expect((await ler()).nextDate).toBe("2026-03-31");

    await updateRecurringAction({}, form({ ...campos, id, nextDate: "2026-04-10" }));
    await recurringOpAction(form({ id, op: "skip" }));
    expect((await ler()).nextDate).toBe("2026-05-10");
  });

  it("numa compra, o valor lê milhares e a quantidade não", async () => {
    const { parseMoney, parseNumber } = await import("./actions/_partilhado");
    expect(parseMoney("1.500")).toBe(1500);
    expect(parseNumber("1.500")).toBe(1.5);
    expect(parseMoney("")).toBeNull();
  });
});

describe("corrigir uma despesa sem lhe mexer na divisão", () => {
  async function corrige(amount: string, extra: Record<string, string>) {
    const { updateExpenseAction } = await import("./actions/despesas");
    const criada = await repo.createExpense({
      spaceId: casa.id, description: "Jantra", amountCents: 1_000, currency: "EUR",
      transactionDate: "2026-08-01", payerId: ana.id, kind: "shared",
      split: { type: "FIXED", weights: { [ana.id]: 300, [rui.id]: 700 } },
      origin: "manual", status: "confirmed", ownerId: ana.id, createdBy: sessao.user.id,
    });
    const r = await updateExpenseAction({}, form({
      id: criada.id, description: "Jantar", amount, transactionDate: "2026-08-01",
      payerId: ana.id, kind: "shared", splitType: "EQUAL", ...extra,
    })).catch(() => ({ error: undefined }));
    return { erro: r.error, depois: await repo.getExpense(criada.id, casa.id, ana.id) };
  }

  it("mantém os valores certos de cada um", async () => {
    const { depois } = await corrige("10", { manterDivisao: "1" });
    expect(depois?.description).toBe("Jantar");
    expect(depois?.split).toEqual({ type: "FIXED", weights: { [ana.id]: 300, [rui.id]: 700 } });
  });

  it("se o total mudou e já não somam, diz e não grava", async () => {
    const { erro, depois } = await corrige("12", { manterDivisao: "1" });
    expect(erro).toContain("deixaram de somar");
    expect(depois?.amountCents).toBe(1_000);
  });
});
