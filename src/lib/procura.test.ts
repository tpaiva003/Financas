import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { destinos, procurar } from "./procura";

const todos = destinos({ isAdmin: true });
const nomes = (t: string) => procurar(todos, t).map((d) => d.label);

describe("procurar páginas e ações", () => {
  it("encontra sem acentos nem maiúsculas", () => {
    expect(nomes("divida")[0]).toBe("Dívidas");
    expect(nomes("EVOLUCAO")[0]).toBe("Evolução");
  });

  it("encontra pelas palavras que as pessoas usam", () => {
    expect(nomes("ordenado")).toContain("Rendimentos");
    expect(nomes("mbway")).toContain("Acertar contas");
    expect(nomes("reforma")).toContain("FIRE");
  });

  it("o que começa pelo que se escreveu vem primeiro", () => {
    expect(nomes("rec")[0]).toBe("Recorrentes");
  });

  it("todas as palavras têm de bater certo", () => {
    expect(nomes("importar corretora")).toEqual(["Importar da corretora"]);
    expect(nomes("zzz")).toEqual([]);
  });

  it("sem nada escrito mostra tudo, com as ações à frente", () => {
    expect(procurar(todos, "  ")).toEqual(todos);
    expect(todos[0]!.label).toBe("Nova despesa");
  });

  it("não mostra a administração a quem não a tem", () => {
    expect(destinos({ isAdmin: false }).map((d) => d.href)).not.toContain("/plataforma");
  });

  it("não leva a lado nenhum que não exista", () => {
    const mortos = todos.filter(
      (d) => !existsSync(join(process.cwd(), "src/app/(app)", d.href, "page.tsx")),
    );
    expect(mortos.map((d) => d.href)).toEqual([]);
  });
});
