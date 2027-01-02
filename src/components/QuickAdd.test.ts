import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * O "+" nunca mais flutua por cima do conteúdo.
 *
 * Havia aqui testes a uma lista de páginas onde o botão se escondia, porque
 * tapava o campo que se estava a preencher. A lista cresceu duas vezes e mesmo
 * assim faltavam-lhe páginas: nos Acertos tapava o formulário, na Análise um
 * valor. O que se guarda agora é a razão de já não ser precisa.
 */
const ler = (...p: string[]) => readFileSync(join(process.cwd(), "src", ...p), "utf8");

describe("adicionar despesa no telemóvel", () => {
  it("vive dentro da barra de baixo, e não por cima da página", () => {
    const layout = ler("app", "(app)", "layout.tsx");
    const barra = layout.slice(layout.indexOf("<nav aria-label=\"Secções\""));
    expect(barra).toContain("<QuickAdd />");
    // Em mais lado nenhum: fora da barra voltava a flutuar.
    expect(layout.slice(0, layout.indexOf(barra))).not.toContain("<QuickAdd />");
    // No comentário conta-se a história; o que interessa é o que se desenha.
    expect(ler("components", "QuickAdd.tsx")).not.toMatch(/className="[^"]*\b(fixed|absolute|sticky)\b/);
  });

  it("nenhum outro botão flutua: o da conversa também saiu de cima", () => {
    const botoes = [...ler("components", "ChatDock.tsx").matchAll(/<button[\s\S]*?>/g)];
    expect(botoes.length).toBeGreaterThan(0);
    for (const [b] of botoes) expect(b).not.toMatch(/\bfixed\b/);
  });
});
