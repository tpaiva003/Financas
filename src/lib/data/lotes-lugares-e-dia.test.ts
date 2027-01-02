/**
 * O que sai para o Supabase: autoria de um lote, pessoais escondidas de um
 * participante, e o que se grava antes de a 0048 e a 0049 correrem.
 *
 * Cliente verdadeiro, rede de mentira: confere-se o pedido.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { SupabaseRepository } from "./supabase-repository";

const pedidos: { metodo: string; url: string; corpo: string }[] = [];
let respostas: Response[] = [];

vi.mock("@/lib/supabase/server", () => ({
  getSupabaseAdmin: () =>
    createClient("http://exemplo.invalid", "chave-ficticia", {
      auth: { persistSession: false },
      global: {
        fetch: async (url: RequestInfo | URL, init?: RequestInit) => {
          pedidos.push({
            metodo: init?.method ?? "GET",
            url: decodeURIComponent(String(url)),
            corpo: String(init?.body ?? ""),
          });
          return respostas.shift()!;
        },
      },
    }),
}));

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json" } });
const contagem = (n: number) => new Response(null, { status: 200, headers: { "content-range": `*/${n}` } });
const SEM_COLUNA = () =>
  json({ code: "PGRST204", message: "Could not find the 'anchor_day' column of 'recurring_templates' in the schema cache" }, 400);

const repo = new SupabaseRepository();
beforeEach(() => {
  pedidos.length = 0;
});

describe("anular um lote", () => {
  it("confirma o autor antes de tocar em alguma coisa", async () => {
    respostas = [json([])];
    expect(await repo.undoImportBatch("imp_1", "amb-1", "u-1")).toBe(0);
    expect(pedidos.map((p) => p.metodo)).toEqual(["GET"]);
    expect(pedidos[0]!.url).toContain("created_by=eq.u-1");
    expect(pedidos[0]!.url).toContain("space_id=eq.amb-1");
  });

  it("sendo de quem pede, elimina e apaga o lote", async () => {
    respostas = [json([{ id: "imp_1" }]), json([{ id: "a" }, { id: "b" }]), json(null)];
    expect(await repo.undoImportBatch("imp_1", "amb-1", "u-1")).toBe(2);
    expect(pedidos.map((p) => p.metodo)).toEqual(["GET", "PATCH", "DELETE"]);
  });
});

describe("pessoais escondidas de um participante", () => {
  it("só são da pessoa se todas o forem", async () => {
    respostas = [contagem(3), contagem(3)];
    expect(await repo.hasHiddenPersonalExpenses("m-1", "amb-1", "u-1")).toBe(false);
    // A diferença inclui as que não têm autor registado.
    respostas = [contagem(3), contagem(2)];
    expect(await repo.hasHiddenPersonalExpenses("m-1", "amb-1", "u-1")).toBe(true);
    for (const p of pedidos) {
      expect(p.url).toContain("space_id=eq.amb-1");
      expect(p.url).toContain("owner_id=eq.m-1");
      expect(p.url).toContain("visible_to_partner=not.is.true");
    }
  });

  it("sem conta nenhuma em causa, basta haver uma", async () => {
    respostas = [contagem(1)];
    expect(await repo.hasHiddenPersonalExpenses("m-1", "amb-1", null)).toBe(true);
    respostas = [contagem(0)];
    expect(await repo.hasHiddenPersonalExpenses("m-1", "amb-1", null)).toBe(false);
  });
});

describe("uma recorrente antes da 0048", () => {
  const nova = {
    spaceId: "amb-1", description: "Renda", payerId: "m-1", kind: "shared" as const,
    split: { type: "EQUAL" as const }, amountCents: 1000, valueType: "fixed" as const,
    frequency: "monthly" as const, nextDate: "2026-01-31", anchorDay: 31,
  };

  it("grava-se na mesma, sem o dia", async () => {
    respostas = [SEM_COLUNA(), json({ id: "rec_1", next_date: "2026-01-31" })];
    expect((await repo.createRecurring(nova)).anchorDay).toBeNull();
    expect(pedidos[0]!.corpo).toContain("anchor_day");
    expect(pedidos[1]!.corpo).not.toContain("anchor_day");

    pedidos.length = 0;
    respostas = [SEM_COLUNA(), new Response(null, { status: 204 })];
    await repo.updateRecurring("rec_1", "amb-1", { description: "Outra", anchorDay: 10 });
    expect(JSON.parse(pedidos[1]!.corpo)).toMatchObject({ description: "Outra" });
    expect(pedidos[1]!.corpo).not.toContain("anchor_day");
  });

  it("outro erro não se repete nem se esconde", async () => {
    respostas = [json({ message: "permission denied" }, 403)];
    await expect(repo.createRecurring(nova)).rejects.toThrow("permission denied");
    expect(pedidos).toHaveLength(1);
  });
});

describe("a moeda de um estudo antes de a 0049 correr", () => {
  const SEM_MOEDA = () =>
    json({ code: "PGRST204", message: "Could not find the 'currency' column of 'valuations' in the schema cache" }, 400);
  const estudo = {
    fcfCents: 1,
    shares: 1,
    netDebtCents: 0,
    discountPct: 8,
    perpetualPct: 2,
    years: 10,
    marginPct: 30,
    scenarios: [],
    weightedPriceCents: 100,
    priceAtStudyCents: 100,
    upsidePct: 0,
    valuedAt: "2027-01-02",
    currency: "USD",
  };
  const nova = { spaceId: "amb-1", symbol: null, name: "Ensaio", stage: "estudo" as const, studyDate: "2027-01-02", notes: null };

  it("grava o estudo na mesma, sem a moeda", async () => {
    respostas = [SEM_MOEDA(), json(null, 201), SEM_MOEDA(), json(null)];
    await repo.createValuation({ ...nova, estudo });
    await repo.setValuationEstudo("val_1", "amb-1", estudo);
    expect(pedidos.map((p) => p.corpo.includes('"currency":"USD"'))).toEqual([true, false, true, false]);
    expect(pedidos[3]!.url).toContain("space_id=eq.amb-1");
  });

  it("confirmar só a moeda dá erro, em vez de fingir que gravou", async () => {
    respostas = [SEM_MOEDA()];
    await expect(repo.updateValuation("val_1", "amb-1", { currency: "USD" })).rejects.toThrow("currency");
  });

  it("outro erro não é engolido", async () => {
    respostas = [json({ message: "sem ligação" }, 400)];
    await expect(repo.createValuation({ ...nova, estudo })).rejects.toThrow("sem ligação");
    expect(pedidos).toHaveLength(1);
  });
});
