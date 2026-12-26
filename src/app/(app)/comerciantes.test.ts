/**
 * Juntar comerciantes, da action ao relatório.
 *
 * Corre contra o repositório de mentira: o que se mede é o que os relatórios
 * passam a mostrar, e que as despesas ficam como estavam.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { MockRepository } from "@/lib/data/mock-repository";
import { ESCRITA_CONGELADA } from "@/lib/congelamento";

const ctx = {
  space: { id: "", name: "Casa", plan: "full" },
  user: { id: "u1", name: "Tiago", email: "tiago@example.com" },
  viewerRole: "full",
  viewerMemberId: "m1",
  congelado: false,
};

vi.mock("@/lib/data", async () => {
  const { MockRepository: M } = await import("@/lib/data/mock-repository");
  const repo = new M();
  return { getRepository: () => repo };
});
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/space", () => ({ getSpaceContext: async () => ctx }));

const {
  darNomeComercianteAction,
  juntarComerciantesAction,
  separarComercianteAction,
  tirarNomeComercianteAction,
} = await import("./actions/comerciantes");
const { getSpaceReport } = await import("@/lib/services/reports-service");
const { getRepository } = await import("@/lib/data");
const repo = getRepository() as unknown as MockRepository;

function form(campos: Record<string, string | string[]>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campos)) for (const x of [v].flat()) fd.append(k, x);
  return fd;
}

async function despesa(description: string, amountCents: number, extra: object = {}) {
  await repo.createExpense({
    spaceId: ctx.space.id,
    description,
    amountCents,
    currency: "EUR",
    transactionDate: new Date().toISOString().slice(0, 10),
    payerId: "m1",
    kind: "shared",
    split: { type: "EQUAL" },
    origin: "manual",
    status: "confirmed",
    ownerId: "m1",
    createdBy: "u1",
    ...extra,
  } as Parameters<MockRepository["createExpense"]>[0]);
}

const relatorio = (spaceId = ctx.space.id, viewer = "m1") =>
  getSpaceReport(spaceId, viewer, [], [], "tudo");
const porComerciante = async (spaceId?: string) =>
  Object.fromEntries((await relatorio(spaceId)).byMerchant.map((s) => [s.label, s.amountCents]));

let n = 0;
beforeEach(async () => {
  Object.assign(ctx, { congelado: false, viewerRole: "full", viewerMemberId: "m1" });
  // Um ambiente novo por teste: o repositório é o mesmo para todos.
  ctx.space = { ...ctx.space, id: `amb-${++n}` };
  await despesa("PADARIA CENTRAL", 300);
  await despesa("PADARIA CENTRLA", 200);
  await despesa("CONTINENTE GAIA", 1000);
});

const JUNTAR = { key: ["padaria central", "padaria centrla"], nome: "Padaria" };

describe("do gesto ao relatório", () => {
  it("junta, conta junto nos totais e nas médias, e desfaz", async () => {
    const antes = await porComerciante();
    expect(await juntarComerciantesAction(form(JUNTAR))).toEqual({ message: "Juntos em «Padaria»." });

    expect(await porComerciante()).toEqual({ Continente: 1000, Padaria: 500 });
    const r = await relatorio();
    expect(r.merchantAverages.rows.find((x) => x.label === "Padaria")?.currentCents).toBe(500);
    expect(r.totalCents).toBe(1500);

    // As despesas não mudaram: é só agrupamento.
    const descricoes = (await repo.listExpenses({ spaceId: ctx.space.id, viewerId: "m1" })).map((e) => e.description);
    expect(descricoes).toContain("PADARIA CENTRLA");

    await separarComercianteAction(form({ key: "padaria centrla" }));
    expect(await porComerciante()).toEqual(antes);
  });

  it("a mesma descrição noutro ambiente continua separada", async () => {
    await juntarComerciantesAction(form(JUNTAR));
    const meu = ctx.space.id;
    ctx.space = { ...ctx.space, id: `${meu}-outro` };
    await despesa("PADARIA CENTRAL", 1);
    await despesa("PADARIA CENTRLA", 2);
    expect(await porComerciante()).toEqual({ "padaria central": 1, "padaria centrla": 2 });
    // E desfazer daqui não chega ao outro.
    await separarComercianteAction(form({ key: "padaria centrla" }));
    expect(await porComerciante(meu)).toEqual({ Continente: 1000, Padaria: 500 });
  });

  it("sem nome, fica o da marca; e juntar uma marca a outra coisa também funciona", async () => {
    await juntarComerciantesAction(form({ key: ["continente", "padaria central"] }));
    expect(await porComerciante()).toEqual({ Continente: 1300, "padaria centrla": 200 });
  });

  it("dá nome e volta ao original", async () => {
    await darNomeComercianteAction(form({ key: "padaria central", nome: "  A   Padaria " }));
    expect(await porComerciante()).toHaveProperty("A Padaria", 300);
    await tirarNomeComercianteAction(form({ key: "padaria central" }));
    expect(await porComerciante()).toHaveProperty("padaria central", 300);
  });
});

describe("o que não passa", () => {
  it("o mesmo duas vezes, o que já está junto, e o que não existe", async () => {
    expect((await juntarComerciantesAction(form({ key: ["continente", "continente"] }))).error).toMatch(/diferentes/);
    expect((await juntarComerciantesAction(form({ key: ["continente", "nunca visto"] }))).error).toMatch(/já não está/);
    expect((await darNomeComercianteAction(form({ key: "continente", nome: " " }))).error).toMatch(/nome/);
    expect(await repo.listMerchantAliases(ctx.space.id)).toEqual([]);
  });

  it("uma despesa pessoal de outra pessoa não se vê nem se junta", async () => {
    await despesa("LOJA SURPRESA", 5000, { kind: "personal", ownerId: "m2", payerId: "m2" });
    expect((await relatorio()).merchantGroups.map((g) => g.key)).not.toContain("loja surpresa");
    expect((await juntarComerciantesAction(form({ key: ["continente", "loja surpresa"] }))).error).toMatch(/já não está/);

    // Quem é dono dela junta-a: os outros continuam sem ver que ela existe.
    ctx.viewerMemberId = "m2";
    await juntarComerciantesAction(form({ key: ["continente", "loja surpresa"] }));
    const continente = (await relatorio(ctx.space.id, "m1")).merchantGroups.find((g) => g.key === "continente");
    expect(continente?.membros.map((m) => m.key)).toEqual(["continente"]);
  });

  it("sem a tabela, diz que falta a migração", async () => {
    const erro = new Error("Could not find the table 'public.merchant_aliases' in the schema cache");
    const espia = vi.spyOn(repo, "upsertMerchantAliases").mockRejectedValue(erro);
    expect((await juntarComerciantesAction(form(JUNTAR))).error).toMatch(/migração 0047/);
    espia.mockRestore();
  });
});

describe("congelamento e permissões", () => {
  const TODAS = {
    juntarComerciantesAction: () => juntarComerciantesAction(form(JUNTAR)),
    darNomeComercianteAction: () => darNomeComercianteAction(form({ key: "continente", nome: "X" })),
    tirarNomeComercianteAction: () => tirarNomeComercianteAction(form({ key: "continente" })),
    separarComercianteAction: () => separarComercianteAction(form({ key: "continente" })),
  };

  it("estão aqui todas as actions do ficheiro", () => {
    const fonte = readFileSync(join(process.cwd(), "src/app/(app)/actions/comerciantes.ts"), "utf8");
    // O teste-guarda do congelamento só vê ficheiros que comecem assim.
    expect(fonte).toMatch(/^\s*["']use server["']/);
    const nomes = [...fonte.matchAll(/^export async function (\w+)/gm)].map((m) => m[1]);
    expect(nomes.sort()).toEqual(Object.keys(TODAS).sort());
    expect([...fonte.matchAll(/^export /gm)]).toHaveLength(nomes.length);
  });

  it.each(Object.entries(TODAS))("%s recusa num ambiente congelado", async (_nome, chamar) => {
    ctx.congelado = true;
    expect(await chamar()).toEqual({ error: ESCRITA_CONGELADA });
    expect(await repo.listMerchantAliases(ctx.space.id)).toEqual([]);
  });

  it.each(Object.entries(TODAS))("%s recusa a quem só submete", async (_nome, chamar) => {
    ctx.viewerRole = "submitter";
    expect((await chamar()).error).toMatch(/participantes plenos/);
  });
});
