/**
 * Importar para um ambiente congelado é recusado, e diz-se porquê.
 *
 * O ambiente aberto no ecrã está bom; o congelado é o de destino. Era por aí
 * que passava: a action só olhava para o que estava aberto. E recusar não
 * chega se as linhas forem parar em silêncio ao ambiente por omissão.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MockRepository } from "@/lib/data/mock-repository";

const estado = vi.hoisted(() => ({ congelado: true }));

vi.mock("@/lib/data", async () => {
  const { MockRepository: M } = await import("@/lib/data/mock-repository");
  const repo = new M();
  return { getRepository: () => repo };
});
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/session", () => ({ requireUser: async () => ({}), getUser: async () => ({}) }));
vi.mock("@/lib/space", () => {
  const ambiente = (id: string, name: string, congelado: boolean) => {
    const membros = [{ id: `${id}-m`, spaceId: id, name: "Ana", linkedUserId: "u1" }];
    return {
      space: { id, name, plan: "free", createdAt: "" },
      members: membros,
      fullMembers: membros,
      viewerRole: "full",
      viewerMemberId: `${id}-m`,
      congelado,
    };
  };
  const todos = () => [
    ambiente("aberto-dc", "Casa", false),
    ambiente("gelado-dc", "Férias", estado.congelado),
  ];
  return {
    getSpaceContext: async () => ({
      ...todos()[0]!,
      user: { id: "u1", name: "Ana", email: "ana@example.com" },
      spaces: todos().map((t) => t.space),
    }),
    getTargetSpace: async (_ctx: unknown, id: string) =>
      todos().find((t) => t.space.id === id) ?? null,
    SPACE_COOKIE: "espaco",
  };
});

import { getRepository } from "@/lib/data";
import {
  commitImportAction,
  deleteImportReminderAction,
  previewImportAction,
  saveImportReminderAction,
  undoImportBatchAction,
} from "../actions/importacao";

const repo = getRepository() as unknown as MockRepository;
const quantas = async (id: string) =>
  (await repo.listExpenses({ spaceId: id, viewerId: `${id}-m` })).length;

function form(campos: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campos)) fd.set(k, v);
  return fd;
}

let n = 0;
/** Uma linha para cada destino dado. */
function confirmar(destinos: string[], porOmissao = "aberto-dc") {
  n += 1;
  return commitImportAction(
    {},
    form({
      payload: JSON.stringify({
        defaultSpaceId: porOmissao,
        source: "activo",
        fileName: "extrato.csv",
        rowCount: destinos.length,
        duplicateCount: 0,
        payerId: `${porOmissao}-m`,
        splitType: "EQUAL",
        rows: destinos.map((spaceId, i) => ({
          uid: `dc-${n}-${i}`,
          description: "Compra",
          transactionDate: "2026-01-05",
          amountCents: 100,
          categoryId: null,
          kind: "shared",
          spaceId,
        })),
      }),
    }),
  );
}

function ler(spaceId: string) {
  const fd = form({ source: "activo", spaceId });
  fd.set("file", new File(["Data;Descrição;Valor\n05-01-2026;Compra;-10,00"], "extrato.csv"));
  return previewImportAction({}, fd);
}

beforeEach(() => {
  estado.congelado = true;
});

describe("um ambiente congelado como destino da importação", () => {
  it("a gravação recusa tudo, diz qual é, e nada vai para o ambiente por omissão", async () => {
    const r = await confirmar(["aberto-dc", "gelado-dc"]);
    expect(r.ok).toBeUndefined();
    expect(r.error).toContain("O ambiente Férias está congelado");
    expect(r.error).toContain("Não foi importado nada");
    expect(await quantas("aberto-dc")).toBe(0);
    expect(await quantas("gelado-dc")).toBe(0);
  });

  it("recusa também quando o congelado é o ambiente por omissão", async () => {
    expect((await confirmar(["gelado-dc"], "gelado-dc")).error).toContain("Férias está congelado");
    expect(await quantas("aberto-dc")).toBe(0);
  });

  it("a pré-visualização recusa-o como destino, e não o oferece por linha", async () => {
    expect((await ler("gelado-dc")).error).toContain("Férias está congelado");

    const { preview } = await ler("aberto-dc");
    expect(preview?.spaces.map((s) => s.id)).toEqual(["aberto-dc"]);
  });

  it("um destino que não é da pessoa recusa-se, em vez de mudar de ambiente", async () => {
    const r = await confirmar(["aberto-dc", "de-outra-pessoa"]);
    expect(r.error).toContain("onde não podes importar");
    expect(await quantas("aberto-dc")).toBe(0);
  });

  it("depois de reativado, importa para os dois", async () => {
    estado.congelado = false;
    expect((await confirmar(["aberto-dc", "gelado-dc"])).ok).toBe(true);
    expect(await quantas("gelado-dc")).toBe(1);
    expect((await ler("gelado-dc")).preview?.spaces).toHaveLength(2);
  });

  it("anular um lote e mexer nos lembretes também olham para o ambiente visado", async () => {
    estado.congelado = false;
    await confirmar(["gelado-dc"]);
    const lembrete = form({ spaceId: "gelado-dc", source: "activo", frequency: "monthly" });
    await saveImportReminderAction(lembrete);
    const antes = await quantas("gelado-dc");
    const [lote] = await repo.listImportBatches("gelado-dc");

    estado.congelado = true;
    await undoImportBatchAction(form({ id: lote!.id, spaceId: "gelado-dc" }));
    await deleteImportReminderAction(lembrete);
    await saveImportReminderAction(form({ spaceId: "gelado-dc", source: "bankinter" }));

    expect(await quantas("gelado-dc")).toBe(antes);
    expect((await repo.listImportReminders("gelado-dc")).map((l) => l.source)).toEqual(["activo"]);
  });
});
