import { describe, expect, it, vi } from "vitest";

const guardado = vi.hoisted(() => ({ caminho: "", tipo: "" }));

vi.mock("@/lib/env", () => ({ dataMode: () => "supabase" }));
vi.mock("@/lib/supabase/server", () => ({
  getSupabaseAdmin: () => ({
    storage: {
      from: () => ({
        upload: async (caminho: string, _bytes: Buffer, o: { contentType: string }) => {
          guardado.caminho = caminho;
          guardado.tipo = o.contentType;
          return { error: null };
        },
      }),
    },
  }),
}));

import { uploadReceipt } from "./receipts-service";

describe("o tipo com que um recibo fica guardado", () => {
  it.each([
    ["foto.jpg", "image/jpeg", "image/jpeg"],
    ["fatura.pdf", "application/pdf", "application/pdf"],
    ["pagina.html", "text/html", "application/octet-stream"],
    ["desenho.svg", "image/svg+xml", "application/octet-stream"],
    ["sem-tipo.heic", "", "application/octet-stream"],
  ])("%s (%s)", async (nome, tipo, esperado) => {
    await uploadReceipt("e1", "casa", new File(["x"], nome, { type: tipo }));
    expect(guardado.tipo).toBe(esperado);
  });

  it("o nome do ficheiro só contribui com a extensão, limpa", async () => {
    await uploadReceipt("e1", "casa", new File(["x"], "a./../../b", { type: "image/png" }));
    expect(guardado.caminho).toMatch(/^casa\/e1-[0-9a-f-]{36}\.b$/);
  });
});
