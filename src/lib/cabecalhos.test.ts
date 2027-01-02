import { describe, expect, it } from "vitest";
import { cabecalhosDeSeguranca, politicaDeConteudo } from "./cabecalhos.mjs";

describe("cabeçalhos de segurança", () => {
  it("em produção não se corre código escrito em texto, nem se mete a app noutra página", () => {
    const csp = politicaDeConteudo();
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).not.toContain("ws:");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
  });

  it("os envios diretos para o Supabase continuam a poder sair", () => {
    expect(politicaDeConteudo()).toMatch(/connect-src [^;]*supabase\.co/);
  });

  it("o next.config manda-os em todas as páginas", async () => {
    const { default: config } = await import("../../next.config.mjs");
    const regras = await config.headers!();
    const tudo = regras.find((r) => r.source === "/:path*")!.headers.map((h) => h.key);
    expect(tudo).toEqual(cabecalhosDeSeguranca().map((h) => h.key));
  });
});
