import { describe, expect, it } from "vitest";
import { mensagemDeEntrada } from "./mensagem-de-entrada";

describe("mensagemDeEntrada", () => {
  it("dados errados mandam confirmar os dois campos, sem dizer qual falhou", () => {
    const m = mensagemDeEntrada("CredentialsSignin");
    expect(m).toContain("email ou a palavra-chave");
    expect(m).not.toMatch(/não existe|registad/);
  });

  it("uma falha nossa não manda ninguém duvidar da palavra-chave", () => {
    for (const c of ["Configuration", "sem-resposta", "outra-coisa"]) {
      expect(mensagemDeEntrada(c), c).not.toContain("palavra-chave");
    }
  });
});
