/**
 * A letra a 200% não perde nada para fora do ecrã.
 *
 * **Porque é que isto é um teste que lê código-fonte.** Medir a sério pede a
 * app a servir e um browser. O que se guarda aqui são as decisões que fazem a
 * medição dar zero, e que se desfazem sem ninguém dar por isso: com a letra
 * normal, tirá-las não muda um píxel.
 */

import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const RAIZ = join(process.cwd(), "src");
const CSS = readFileSync(join(RAIZ, "app", "globals.css"), "utf8");

/**
 * Ficam por converter: estavam a ser mexidos noutra frente quando a regra
 * nasceu. A lista só pode encolher.
 */
const POR_CONVERTER = [
  "app/(app)/importar/page.tsx",
  "components/ImportWizard.tsx",
  "components/ReportsContent.tsx",
];

describe("letra aumentada", () => {
  it("o texto mede-se em rem: em px não cresce com a letra do sistema", () => {
    const emPx = (readdirSync(RAIZ, { recursive: true }) as string[])
      .filter((f) => f.endsWith(".tsx") && !POR_CONVERTER.includes(f))
      .filter((f) => /\btext-\[[\d.]+px\]/.test(readFileSync(join(RAIZ, f), "utf8")));
    expect(emPx, `escreve em rem (11px = 0.6875rem):\n${emPx.join("\n")}`).toEqual([]);
  });

  it("uma grelha sem colunas declaradas não cresce com o conteúdo", () => {
    expect(CSS).toMatch(/\n {2}\.grid \{\s*grid-template-columns: minmax\(0, 1fr\);/);
  });

  it("ninguém proíbe de aproximar com os dedos", () => {
    expect(readFileSync(join(RAIZ, "app", "layout.tsx"), "utf8")).not.toMatch(
      /maximumScale|userScalable/,
    );
  });
});

describe("contraste do texto mais apagado", () => {
  const luz = (c: number[]) => {
    const [r, g, b] = c.map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contraste = (a: number[], b: number[]) => {
    const [x, y] = [luz(a), luz(b)].sort((m, n) => n - m) as [number, number];
    return (x + 0.05) / (y + 0.05);
  };
  const cores = (nome: string) =>
    [...CSS.matchAll(new RegExp(`--c-${nome}: (\\d+) (\\d+) (\\d+);`, "g"))].map((m) =>
      m.slice(1, 4).map(Number),
    );

  it("chega a 4,5:1 em todas as superfícies, nos dois temas e nas molduras", () => {
    const apagado = cores("fg-faint");
    expect(apagado.length).toBe(4);
    for (const fundo of ["bg", "panel", "panel2"]) {
      const fundos = cores(fundo);
      expect(fundos.length).toBe(apagado.length);
      apagado.forEach((c, i) => expect(contraste(c, fundos[i]!)).toBeGreaterThanOrEqual(4.5));
    }
  });
});
