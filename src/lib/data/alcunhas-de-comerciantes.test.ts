/**
 * As alcunhas no repositório: a fronteira do ambiente e a tabela por criar.
 *
 * O lado do Supabase corre com o cliente verdadeiro e uma rede de mentira: o que
 * se confere é o pedido que sairia daqui, com o ambiente lá dentro.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { MockRepository } from "./mock-repository";
import { SupabaseRepository } from "./supabase-repository";
import { tabelaInexistente } from "./tabela-inexistente";

const pedidos: { metodo: string; url: string; corpo: string }[] = [];
let resposta: () => Response;

vi.mock("@/lib/supabase/server", () => ({
  getSupabaseAdmin: () =>
    createClient("http://exemplo.invalid", "chave-ficticia", {
      auth: { persistSession: false },
      global: {
        fetch: async (url: RequestInfo | URL, init?: RequestInit) => {
          pedidos.push({
            metodo: init?.method ?? "GET",
            url: decodeURIComponent(String(url)).replace(/\+/g, " "),
            corpo: String(init?.body ?? ""),
          });
          return resposta();
        },
      },
    }),
}));

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), {
    status,
    headers: { "content-type": "application/json" },
  });

const SEM_TABELA = {
  code: "PGRST205",
  message: "Could not find the table 'public.merchant_aliases' in the schema cache",
  details: null,
  hint: null,
};

const linha = { originKey: "a a", targetKey: "b b", targetName: "B" };

describe("isolamento entre ambientes", () => {
  it("no mock, ler, gravar e apagar ficam no ambiente", async () => {
    const repo = new MockRepository();
    await repo.upsertMerchantAliases("amb-1", [linha], "u1");
    await repo.upsertMerchantAliases("amb-2", [{ ...linha, targetName: "Outro" }], "u2");

    expect((await repo.listMerchantAliases("amb-1")).map((a) => a.targetName)).toEqual(["B"]);
    await repo.deleteMerchantAliases("amb-1", ["a a"]);
    expect(await repo.listMerchantAliases("amb-1")).toEqual([]);
    expect((await repo.listMerchantAliases("amb-2")).map((a) => a.targetName)).toEqual(["Outro"]);
  });
});

describe("Supabase", () => {
  const repo = new SupabaseRepository();
  beforeEach(() => {
    pedidos.length = 0;
    resposta = () => json([]);
  });

  it("todos os pedidos levam o ambiente", async () => {
    await repo.listMerchantAliases("amb-1");
    await repo.upsertMerchantAliases("amb-1", [linha], "u1");
    await repo.deleteMerchantAliases("amb-1", ["a a"]);

    expect(pedidos.map((p) => p.metodo)).toEqual(["GET", "POST", "DELETE"]);
    expect(pedidos[0]!.url).toContain("space_id=eq.amb-1");
    expect(pedidos[1]!.url).toContain("on_conflict=space_id,origin_key");
    expect(JSON.parse(pedidos[1]!.corpo)).toEqual([
      { space_id: "amb-1", origin_key: "a a", target_key: "b b", target_name: "B", created_by: "u1" },
    ]);
    expect(pedidos[2]!.url).toContain("space_id=eq.amb-1");
    expect(pedidos[2]!.url).toContain("origin_key=in.(a a)");
  });

  it("sem nada para apagar, não pede nada", async () => {
    await repo.deleteMerchantAliases("amb-1", []);
    await repo.upsertMerchantAliases("amb-1", [], "u1");
    expect(pedidos).toEqual([]);
  });

  it("tabela por criar: lê vazio, e gravar dá erro", async () => {
    resposta = () => json(SEM_TABELA, 404);
    expect(await repo.listMerchantAliases("amb-1")).toEqual([]);
    await expect(repo.upsertMerchantAliases("amb-1", [linha], "u1")).rejects.toThrow(
      "merchant_aliases",
    );
  });

  it("qualquer outro erro sobe", async () => {
    resposta = () => json({ code: "42501", message: "permission denied for table merchant_aliases" }, 403);
    await expect(repo.listMerchantAliases("amb-1")).rejects.toThrow("permission denied");
  });
});

it("reconhece as duas frases, e só para a tabela certa", () => {
  expect(tabelaInexistente(new Error('relation "public.merchant_aliases" does not exist'), "merchant_aliases")).toBe(true);
  expect(tabelaInexistente(new Error('relation "expenses" does not exist'), "merchant_aliases")).toBe(false);
  expect(tabelaInexistente(new Error('column "x" of relation "merchant_aliases" does not exist'), "merchant_aliases")).toBe(false);
});
