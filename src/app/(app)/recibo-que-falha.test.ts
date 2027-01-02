/**
 * O recibo que não ficou guardado diz-se, e não leva nada com ele.
 *
 * A falha era engolida: a despesa gravava-se sem recibo e a pessoa só dava por
 * isso no dia em que precisasse dele. O Storage aqui é uma lista em memória que
 * falha quando se manda; o resto é o código verdadeiro.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { MockRepository } from "@/lib/data/mock-repository";
import type { Member, Space } from "@/lib/data";
import { lerAvisoRecibo } from "@/lib/aviso-recibo";

const s = vi.hoisted(() => ({
  user: { id: "u-ana", name: "Ana", email: "ana@exemplo.pt" },
  espaco: "",
  /** caminho -> conteúdo */
  storage: new Map<string, string>(),
  erroNoEnvio: null as null | { message: string; statusCode?: string },
  rede: false,
}));

vi.mock("@/lib/session", () => ({ requireUser: async () => s.user }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/headers", () => ({
  cookies: () => ({ get: () => ({ value: s.espaco }), set: () => {} }),
}));
vi.mock("next/navigation", () => ({
  redirect: (para: string) => {
    throw new Error(`REDIRECT ${para}`);
  },
}));
vi.mock("@/lib/env", async (original) => ({
  ...(await original<typeof import("@/lib/env")>()),
  dataMode: () => "supabase",
}));
vi.mock("@/lib/supabase/server", () => ({
  getSupabaseAdmin: () => ({
    storage: {
      from: () => ({
        upload: async (caminho: string, bytes: Buffer) => {
          if (s.rede) throw new TypeError("fetch failed");
          if (s.erroNoEnvio) return { error: s.erroNoEnvio };
          s.storage.set(caminho, bytes.toString());
          return { error: null };
        },
        remove: async (caminhos: string[]) => {
          for (const c of caminhos) s.storage.delete(c);
          return { error: null };
        },
      }),
    },
  }),
}));
vi.mock("@/lib/data", async () => {
  const { MockRepository: M } = await import("@/lib/data/mock-repository");
  const repo = new M();
  return { getRepository: () => repo };
});

const repo = new MockRepository();
let casa: Space;
let ana: Member;

function campos(extra: Record<string, string> = {}, recibo = "novo"): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries({
    description: "Mercearia",
    amount: "5,63",
    transactionDate: "2026-08-02",
    payerId: ana.id,
    kind: "shared",
    ...extra,
  }))
    f.set(k, v);
  f.set("receipt", new File([recibo], "talao.jpg", { type: "image/jpeg" }));
  return f;
}

async function destino(p: Promise<unknown>): Promise<string> {
  const e = await p.then(
    () => new Error("não redirecionou"),
    (x: Error) => x,
  );
  return e.message.replace("REDIRECT ", "");
}

const criar = async () =>
  destino((await import("./actions/despesas")).createExpenseAction({}, campos()));
const editar = async (id: string) =>
  destino((await import("./actions/despesas")).updateExpenseAction({}, campos({ id }, "novo")));

const despesas = () => repo.listExpenses({ spaceId: casa.id, viewerId: ana.id });

/** Uma despesa que já tem recibo, guardado como a app o guardava. */
async function comRecibo() {
  s.storage.clear();
  await criar();
  const [e] = await despesas();
  const antigo = `${casa.id}/${e!.id}.jpg`;
  s.storage.clear();
  s.storage.set(antigo, "antigo");
  await repo.setReceiptPath(e!.id, casa.id, antigo);
  return { id: e!.id, antigo };
}

async function ligacaoFalha() {
  const { getRepository } = await import("@/lib/data");
  return vi.spyOn(getRepository(), "setReceiptPath");
}

beforeEach(async () => {
  vi.restoreAllMocks();
  s.storage.clear();
  s.erroNoEnvio = null;
  s.rede = false;
  casa = await repo.createSpace({
    name: "Casa",
    createdBy: "u-ana",
    plan: "full",
    members: [
      { name: "Ana", linkedUserId: "u-ana" },
      { name: "Rui", linkedUserId: "u-rui" },
    ],
  });
  ana = (await repo.listMembers(casa.id)).find((m) => m.name === "Ana")!;
  s.espaco = casa.id;
});

describe("criar uma despesa com recibo", () => {
  it("quando corre bem, vai para a lista sem aviso", async () => {
    expect(await criar()).toBe("/despesas");
    const [e] = await despesas();
    expect(s.storage.get(e!.receiptPath!)).toBe("novo");
  });

  it.each([
    ["o Storage responde com erro", () => void (s.erroNoEnvio = { message: "timeout" }), "recibo-falhou"],
    ["a rede cai", () => void (s.rede = true), "recibo-falhou"],
    [
      "o tipo é recusado",
      () => void (s.erroNoEnvio = { message: "mime type image/jpeg is not supported", statusCode: "415" }),
      "recibo-tipo",
    ],
  ])("%s: a despesa fica, uma só, e avisa-se onde se junta o recibo", async (_n, falhar, codigo) => {
    falhar();
    const para = await criar();
    const lista = await despesas();
    expect(lista).toHaveLength(1);
    expect(lista[0]!.receiptPath ?? null).toBeNull();
    expect(para).toBe(`/despesas/${lista[0]!.id}/editar?aviso=${codigo}`);
  });

  it("subiu mas não ficou ligado: avisa e não deixa o ficheiro solto", async () => {
    (await ligacaoFalha()).mockRejectedValue(new Error("base de dados"));
    expect(await criar()).toContain("?aviso=recibo-falhou");
    expect(await despesas()).toHaveLength(1);
    expect(s.storage.size).toBe(0);
  });

  it("ligou-se mas a resposta perdeu-se: não apaga o recibo nem dá alarme falso", async () => {
    (await ligacaoFalha()).mockImplementation(async (id, espaco, caminho) => {
      await repo.setReceiptPath(id, espaco, caminho);
      throw new Error("resposta perdida");
    });
    expect(await criar()).toBe("/despesas");
    const [e] = await despesas();
    expect(s.storage.get(e!.receiptPath!)).toBe("novo");
  });

  it("sem conseguir confirmar, prefere um ficheiro a mais", async () => {
    (await ligacaoFalha()).mockRejectedValue(new Error("base de dados"));
    const { getRepository } = await import("@/lib/data");
    vi.spyOn(getRepository(), "getExpense").mockRejectedValue(new Error("base de dados"));
    expect(await criar()).toContain("?aviso=recibo-falhou");
    expect(s.storage.size).toBe(1);
  });

  it("quem só submete não edita: o aviso aparece na lista", async () => {
    const rui = (await repo.listMembers(casa.id)).find((m) => m.name === "Rui")!;
    await repo.updateMember(rui.id, casa.id, { role: "submitter" });
    s.erroNoEnvio = { message: "timeout" };
    const antes = s.user;
    s.user = { id: "u-rui", name: "Rui", email: "rui@exemplo.pt" };
    try {
      expect(await criar()).toBe("/despesas?aviso=recibo-falhou");
    } finally {
      s.user = antes;
    }
  });
});

describe("trocar o recibo de uma despesa", () => {
  it.each([
    ["o envio falha", async () => void (s.erroNoEnvio = { message: "timeout" })],
    ["a ligação falha", async () => void (await ligacaoFalha()).mockRejectedValue(new Error("bd"))],
  ])("%s: o recibo antigo fica intacto, e avisa-se", async (_n, falhar) => {
    const { id, antigo } = await comRecibo();
    await falhar();
    expect(await editar(id)).toBe(`/despesas/${id}/editar?aviso=recibo-falhou`);
    const e = await repo.getExpense(id, casa.id, ana.id);
    expect(e?.receiptPath).toBe(antigo);
    expect([...s.storage]).toEqual([[antigo, "antigo"]]);
  });

  it("corre bem: passa a valer o novo", async () => {
    const { id } = await comRecibo();
    expect(await editar(id)).toBe("/despesas");
    const e = await repo.getExpense(id, casa.id, ana.id);
    expect(s.storage.get(e!.receiptPath!)).toBe("novo");
  });
});

describe("o código no URL", () => {
  it("só vale o que está na lista", () => {
    expect(lerAvisoRecibo("recibo-tipo")).toBe("recibo-tipo");
    for (const v of ["<b>olá</b>", "toString", "__proto__", "", undefined, ["recibo-tipo"]]) {
      expect(lerAvisoRecibo(v)).toBeNull();
    }
  });
});
