/**
 * A ligação de recuperação é de uso único, e leva as irmãs com ela.
 */

import { describe, expect, it, vi } from "vitest";
import { MockRepository } from "@/lib/data/mock-repository";
import { hashToken } from "@/lib/tokens";
import { verifyPassword } from "@/lib/password";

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

function form(token: string, password: string): FormData {
  const f = new FormData();
  f.set("token", token);
  f.set("password", password);
  f.set("confirm", password);
  return f;
}

async function pedir(userId: string, token: string, validadeMs = 60_000) {
  await repo.createPasswordResetToken({
    userId,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + validadeMs).toISOString(),
  });
}

describe("definir a palavra-chave pela ligação do email", () => {
  it("usar uma ligação gasta-a, e às outras da mesma conta", async () => {
    const { completePasswordResetAction } = await import("./actions");
    await pedir("u-rec", "primeira");
    await pedir("u-rec", "segunda");
    await pedir("u-outra", "de-outra-conta");

    await expect(completePasswordResetAction({}, form("segunda", "segura123"))).rejects.toThrow(
      "REDIRECT",
    );
    for (const token of ["segunda", "primeira"]) {
      const r = await completePasswordResetAction({}, form(token, "diferente123"));
      expect(r.error).toMatch(/já foi usada ou expirou/);
    }
    expect(await verifyPassword("segura123", (await repo.getUserPasswordHash("u-rec"))!)).toBe(true);

    // A conta do lado não tem nada a ver com isto.
    await expect(
      completePasswordResetAction({}, form("de-outra-conta", "segura123")),
    ).rejects.toThrow("REDIRECT");
  });

  it("uma ligação fora de prazo não serve", async () => {
    const { completePasswordResetAction } = await import("./actions");
    await pedir("u-tarde", "tarde", -1000);
    const r = await completePasswordResetAction({}, form("tarde", "segura123"));
    expect(r.error).toMatch(/expirou/);
    expect(await repo.getUserPasswordHash("u-tarde")).toBeNull();
  });
});
