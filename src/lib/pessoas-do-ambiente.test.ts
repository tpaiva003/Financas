import { describe, expect, it } from "vitest";
import { acoesDaPessoa, situacaoDaPessoa } from "./pessoas-do-ambiente";

const base = { emailDoConvite: null, souEu: false, quantasPessoas: 3, haContasParaAssociar: true };

describe("situação de cada pessoa do ambiente", () => {
  it("um convite pendente só conta enquanto não há conta", () => {
    expect(situacaoDaPessoa({ linkedUserId: null }, "a@example.com")).toBe("convidada");
    expect(situacaoDaPessoa({ linkedUserId: "u1", role: "full" }, "a@example.com")).toBe("tudo");
  });

  it("quem submete não passa por alguém com acesso a tudo", () => {
    expect(situacaoDaPessoa({ linkedUserId: "u1", role: "submitter" }, null)).toBe("submete");
  });
});

describe("ações de cada pessoa do ambiente", () => {
  it("só o próprio sai; aos outros retira-se o acesso", () => {
    const comConta = { linkedUserId: "u1", role: "full" as const };
    expect(acoesDaPessoa(comConta, { ...base, souEu: true })).toEqual(["editar", "sair"]);
    expect(acoesDaPessoa(comConta, base)).toEqual(["editar", "retirar-acesso"]);
  });

  it("quem tem conta nunca se elimina", () => {
    for (const role of ["full", "submitter"] as const) {
      expect(acoesDaPessoa({ linkedUserId: "u1", role }, base)).not.toContain("eliminar");
    }
  });

  it("com convite pendente dá para o repetir e para o cancelar", () => {
    const a = acoesDaPessoa({}, { ...base, emailDoConvite: "a@example.com" });
    expect(a).toContain("dar-acesso");
    expect(a).toContain("cancelar-convite");
    expect(acoesDaPessoa({}, base)).not.toContain("cancelar-convite");
  });

  it("a última pessoa não se elimina, e sem contas conhecidas não há o que associar", () => {
    expect(acoesDaPessoa({}, { ...base, quantasPessoas: 1, haContasParaAssociar: false })).toEqual([
      "editar",
      "dar-acesso",
    ]);
  });
});
