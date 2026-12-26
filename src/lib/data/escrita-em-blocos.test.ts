/**
 * As escritas em bloco contra uma API do Supabase de mentira.
 *
 * **Porque não basta o `MockRepository`.** O que pode correr mal aqui é a
 * conversa com a base de dados: o índice único que recusa o bloco inteiro por
 * causa de uma linha, e a resposta que se perde depois de a escrita entrar. O
 * mock não tem nem uma coisa nem outra. Por isso usa-se o cliente verdadeiro,
 * com o `fetch` trocado por uma tabela em memória que se comporta como o
 * Postgres nesses dois pontos. Nada sai para a rede.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { EscritaIncertaError, type CreateExpenseInput } from "./repository";

type Linha = Record<string, unknown> & { id: string };
const tabelas: Record<string, Linha[]> = {};
/** Os pedidos feitos, por ordem: "POST expenses", "GET expenses". */
let pedidos: string[] = [];
/** O que fazer ao próximo pedido deste tipo, em vez de responder bem. */
let avarias: { pedido: string; como: "cai-antes" | "cai-depois" | "recusa" }[] = [];

const json = (corpo: unknown, status: number) =>
  new Response(corpo === null ? null : JSON.stringify(corpo), { status });

async function api(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(String(input));
  const tabela = url.pathname.split("/").pop()!;
  const linhas = (tabelas[tabela] ??= []);
  const pedido = `${init?.method ?? "GET"} ${tabela}`;
  pedidos.push(pedido);
  const i = avarias.findIndex((a) => a.pedido === pedido);
  const avaria = i < 0 ? null : avarias.splice(i, 1)[0]!.como;
  if (avaria === "cai-antes") throw new TypeError("fetch failed");
  if (avaria === "recusa") return json({ code: "23514", message: "violates check" }, 400);

  if (init?.method === "POST") {
    const novas = JSON.parse(String(init.body)) as Linha[];
    // O índice parcial da 0023: por ambiente, só entre as não eliminadas. E a
    // instrução é uma só: um choque recusa o bloco inteiro.
    const chaves = new Set(
      linhas.filter((l) => l.uid && !l.deleted_at).map((l) => `${l.space_id}|${l.uid}`),
    );
    for (const l of novas) {
      const k = `${l.space_id}|${l.uid}`;
      if (l.uid && chaves.has(k)) return json({ code: "23505", message: "duplicate key" }, 409);
      chaves.add(k);
    }
    linhas.push(...novas);
    if (avaria === "cai-depois") throw new TypeError("fetch failed");
    return json(null, 201);
  }

  let fora = linhas;
  for (const [campo, filtro] of url.searchParams) {
    if (filtro.startsWith("eq.")) fora = fora.filter((l) => l[campo] === filtro.slice(3));
    if (filtro === "is.null") fora = fora.filter((l) => (l[campo] ?? null) === null);
    if (filtro.startsWith("in.(")) {
      const valores = new Set(filtro.slice(4, -1).split(","));
      fora = fora.filter((l) => valores.has(String(l[campo])));
    }
  }
  if (init?.method === "PATCH") {
    for (const l of fora) Object.assign(l, JSON.parse(String(init.body)));
    return json(null, 204);
  }
  return json(fora, 200);
}

vi.mock("@/lib/supabase/server", () => {
  const db = createClient("http://supabase.invalid", "chave-de-mentira", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (...a: Parameters<typeof fetch>) => api(...a) },
  });
  return { getSupabaseAdmin: () => db };
});

import { SupabaseRepository } from "./supabase-repository";

const repo = new SupabaseRepository();

const despesa = (uid: string): Omit<CreateExpenseInput, "spaceId"> => ({
  uid,
  description: `Compra ${uid}`,
  amountCents: 1000,
  currency: "EUR",
  transactionDate: "2026-01-05",
  payerId: "m1",
  kind: "shared",
  split: { type: "EQUAL" },
  origin: "import",
  ownerId: "m1",
  createdBy: "u1",
});
const uids = (spaceId: string) =>
  (tabelas.expenses ?? []).filter((l) => l.space_id === spaceId && !l.deleted_at).map((l) => l.uid);

beforeEach(() => {
  for (const t of Object.keys(tabelas)) delete tabelas[t];
  pedidos = [];
  avarias = [];
});

describe("createExpenses", () => {
  it("grava o bloco num pedido só", async () => {
    const r = await repo.createExpenses("casa", ["a", "b", "c"].map(despesa));
    expect(r).toEqual({ criadas: ["a", "b", "c"], repetidas: 0 });
    expect(pedidos).toEqual(["POST expenses"]);
    expect(uids("casa")).toEqual(["a", "b", "c"]);
  });

  it("uma linha que já existe não impede as outras de entrar", async () => {
    await repo.createExpenses("casa", [despesa("b")]);
    const r = await repo.createExpenses("casa", ["a", "b", "c", "c"].map(despesa));
    expect(r).toEqual({ criadas: ["a", "c"], repetidas: 2 });
    expect(uids("casa")).toEqual(["b", "a", "c"]);
  });

  it("um bloco todo repetido não grava nada", async () => {
    await repo.createExpenses("casa", ["a", "b"].map(despesa));
    const r = await repo.createExpenses("casa", ["a", "b"].map(despesa));
    expect(r).toEqual({ criadas: [], repetidas: 2 });
    expect(uids("casa")).toHaveLength(2);
  });

  it("o mesmo UID noutro ambiente, ou apagado neste, não conta como repetido", async () => {
    await repo.createExpenses("ferias", [despesa("a")]);
    await repo.createExpenses("casa", [despesa("b")]);
    tabelas.expenses!.find((l) => l.uid === "b")!.deleted_at = "2026-01-06T00:00:00Z";
    const r = await repo.createExpenses("casa", ["a", "b"].map(despesa));
    expect(r).toEqual({ criadas: ["a", "b"], repetidas: 0 });
  });

  it("se a resposta se perde mas o bloco entrou, conta como entrado", async () => {
    avarias = [{ pedido: "POST expenses", como: "cai-depois" }];
    const r = await repo.createExpenses("casa", ["a", "b"].map(despesa));
    expect(r).toEqual({ criadas: ["a", "b"], repetidas: 0 });
    expect(uids("casa")).toHaveLength(2);
  });

  it("se a ligação cai antes de entrar, falha e não fica nada", async () => {
    avarias = [{ pedido: "POST expenses", como: "cai-antes" }];
    const falha = repo.createExpenses("casa", ["a", "b"].map(despesa));
    await expect(falha).rejects.toThrow("fetch failed");
    await expect(falha).rejects.not.toBeInstanceOf(EscritaIncertaError);
    expect(uids("casa")).toEqual([]);
  });

  it("se também não dá para ir ver, diz que não sabe", async () => {
    avarias = [
      { pedido: "POST expenses", como: "cai-depois" },
      { pedido: "GET expenses", como: "recusa" },
    ];
    await expect(
      repo.createExpenses("casa", ["a", "b"].map(despesa)),
    ).rejects.toBeInstanceOf(EscritaIncertaError);
  });

  it("um erro que não é de repetição falha, sem insistir", async () => {
    avarias = [{ pedido: "POST expenses", como: "recusa" }];
    await expect(repo.createExpenses("casa", [despesa("a")])).rejects.toThrow("violates check");
    expect(pedidos.filter((p) => p.startsWith("POST"))).toHaveLength(1);
  });
});

describe("createAssetTrades", () => {
  const movimento = {
    assetId: "ast1",
    date: "2026-01-05",
    kind: "compra" as const,
    quantity: 1,
    amountCents: 1000,
  };
  const quantos = () => (tabelas.asset_trades ?? []).length;

  it("grava parcelas iguais, todas, num pedido só", async () => {
    await repo.createAssetTrades("casa", [movimento, movimento, movimento]);
    expect(quantos()).toBe(3);
    expect(new Set(tabelas.asset_trades!.map((l) => l.id)).size).toBe(3);
    expect(pedidos).toEqual(["POST asset_trades"]);
  });

  it("distingue o que entrou, o que não entrou e o que não se sabe", async () => {
    avarias = [{ pedido: "POST asset_trades", como: "cai-depois" }];
    await repo.createAssetTrades("casa", [movimento]);
    expect(quantos()).toBe(1);

    avarias = [{ pedido: "POST asset_trades", como: "cai-antes" }];
    await expect(repo.createAssetTrades("casa", [movimento])).rejects.toThrow("fetch failed");
    expect(quantos()).toBe(1);

    avarias = [
      { pedido: "POST asset_trades", como: "cai-antes" },
      { pedido: "GET asset_trades", como: "recusa" },
    ];
    await expect(repo.createAssetTrades("casa", [movimento])).rejects.toBeInstanceOf(
      EscritaIncertaError,
    );
  });
});

describe("updateImportBatch", () => {
  it("acerta as contagens, no ambiente certo", async () => {
    tabelas.import_batches = [
      { id: "imp_1", space_id: "casa", imported_count: 0 },
      { id: "imp_1", space_id: "outra", imported_count: 0 },
    ];
    await repo.updateImportBatch("imp_1", "casa", {
      importedCount: 3,
      duplicateCount: 1,
      lastTransactionDate: "2026-01-05",
    });
    expect(tabelas.import_batches).toEqual([
      {
        id: "imp_1",
        space_id: "casa",
        imported_count: 3,
        duplicate_count: 1,
        last_transaction_date: "2026-01-05",
      },
      { id: "imp_1", space_id: "outra", imported_count: 0 },
    ]);
  });
});
