import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Os textos legais têm de dizer o que a app faz.
 *
 * A Privacidade dizia que só quatro empresas tocavam nos dados enquanto o código
 * mandava recibos e contratos a uma quinta, e uma das quatro nem era usada.
 */
const ler = (p: string) => readFileSync(p, "utf8").replace(/\s+/g, " ");
const privacidade = ler("src/app/privacidade/page.tsx");
const termos = ler("src/app/termos/page.tsx");

describe("textos legais", () => {
  it("a Privacidade nomeia quem recebe dados pessoais", () => {
    for (const empresa of ["Supabase", "Vercel", "Resend", "Anthropic"]) {
      expect(privacidade).toContain(empresa);
    }
  });

  it("não falam de entrar com a Google enquanto o login não tiver esse botão", () => {
    expect(ler("src/app/login/page.tsx")).not.toMatch(/signIn\("google"/);
    expect(privacidade).not.toMatch(/conta Google|com a Google/);
    expect(termos).not.toMatch(/conta Google|com a Google/);
  });

  it("só prometem exportar o que a exportação traz, que são as despesas", () => {
    expect(termos).not.toContain("exportar tudo");
    expect(termos).toContain("exportar as tuas despesas");
  });
});
