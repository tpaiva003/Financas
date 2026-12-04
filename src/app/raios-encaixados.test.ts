/**
 * Cantos encaixados: o que está dentro nunca é mais redondo do que o que o guarda.
 *
 * **O problema que isto apanha.** Dois cantos arredondados, um dentro do
 * outro, só assentam se partilharem o centro: `raio de dentro = raio de fora −
 * folga`, contando a borda como folga. Quando não partilham, a distância entre
 * as duas curvas aperta e alarga ao longo do canto. Ninguém diz "os raios não
 * são concêntricos" — diz que "está esquisito", e não sabe apontar onde.
 *
 * A app tinha três raios (8, 14, 20) e usava o 14 para tudo o que fosse por
 * dentro. Com 16 a 24 px de respiro, o que estava dentro ficava **sempre**
 * mais redondo do que o que o continha: 47 cantos em 51, medidos no browser,
 * e todos a errar no mesmo sentido. O pior era um campo de 14 px dentro de um
 * painel de 14 px — a mesma curva do pai, a 17 px de distância.
 *
 * **Porque é que isto é um teste de código-fonte.** O erro é geométrico e
 * mede-se no browser — `scripts/auditar-cantos.mjs` faz isso, percorre o DOM
 * de 21 rotas e compara cada encaixe. Mas isso precisa da app a servir e de um
 * Chromium, e não corre no `npm run test`. O que corre aqui é a **escada**:
 * se alguém mexer num degrau sem mexer nos outros, a aritmética deixa de
 * fechar e este teste di-lo em segundos.
 */

import { describe, expect, it } from "vitest";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const RAIZ = process.cwd();
const CONFIG = readFileSync(join(RAIZ, "tailwind.config.ts"), "utf8");
const CSS = readFileSync(join(RAIZ, "src", "app", "globals.css"), "utf8");

/** Os raios que o Tailwind traz de origem, em px. */
const DE_ORIGEM: Record<string, number> = {
  none: 0,
  sm: 2,
  DEFAULT: 4,
  md: 6,
  lg: 8,
  xl: 12,
  "2xl": 16,
  "3xl": 24,
};

/** Os que o projeto redefine, lidos do `tailwind.config.ts`. */
function raiosDoProjeto(): Record<string, number> {
  const bloco = /borderRadius:\s*\{([\s\S]*?)\n {6}\},/.exec(CONFIG)?.[1];
  if (!bloco) throw new Error("não encontrei o borderRadius no tailwind.config.ts");
  const out: Record<string, number> = { ...DE_ORIGEM };
  for (const m of bloco.matchAll(/"?([\w-]+)"?:\s*"([\d.]+)rem"/g)) {
    out[m[1]!] = parseFloat(m[2]!) * 16;
  }
  return out;
}

const RAIOS = raiosDoProjeto();

/** O raio, em px, da classe `rounded-*` de uma lista de classes. */
function raioDe(classes: string): number {
  const m = /\brounded-([\w[\]-]+)\b/.exec(classes);
  if (!m) return /\brounded\b/.test(classes) ? RAIOS.DEFAULT! : 0;
  const chave = m[1]!;
  const px = /^\[(\d+)px\]$/.exec(chave);
  if (px) return Number(px[1]);
  const v = RAIOS[chave];
  if (v === undefined) throw new Error(`raio desconhecido: rounded-${chave}`);
  return v;
}

/** O `p-*` de uma lista de classes, em px (a folga de cada lado). */
function folgaDe(classes: string): number {
  const m = /\bp-([\d.]+)\b/.exec(classes);
  return m ? parseFloat(m[1]!) * 4 : 0;
}

/** O corpo `@apply` de uma classe do `globals.css`. */
function classe(nome: string): string {
  const re = new RegExp(`\\.${nome.replace(/[.\s]/g, "\\$&")}[^{]*\\{[\\s\\S]*?@apply ([^;]+);`, "m");
  const m = re.exec(CSS);
  if (!m) throw new Error(`não encontrei a classe .${nome} no globals.css`);
  return m[1]!.replace(/\s+/g, " ");
}

/**
 * O raio que o canto de dentro devia ter.
 *
 * Até metade do raio de fora, partilham o centro. Acima disso, trava em
 * metade: mais do que isso e a curva de dentro fica apertada de mais para o
 * que a de fora promete. Com folga a mais de duas vezes o raio, já ninguém
 * lê os dois cantos em conjunto e o de dentro pode ter o que quiser.
 */
function idealDe(raioFora: number, folga: number): number | null {
  if (folga <= raioFora / 2) return raioFora - folga;
  if (folga <= 2 * raioFora) return raioFora / 2;
  return null;
}

/** 1 px de margem: o browser arredonda, e ninguém vê menos do que isso. */
const TOLERANCIA = 1.5;

describe("a escada dos raios", () => {
  it("o raio de dentro é metade do do cartão", () => {
    // É o que a regra pede para as folgas que a app usa (16 a 24 px), e é
    // de onde vem o número: 20 / 2.
    expect(RAIOS["2xl"]).toBe(20);
    expect(RAIOS.inner).toBe(10);
    expect(RAIOS.inner).toBe(RAIOS["2xl"]! / 2);
  });

  it("cada degrau é aproximadamente metade do anterior", () => {
    const escada = [RAIOS["2xl"]!, RAIOS.inner!, RAIOS.md!];
    for (let i = 1; i < escada.length; i++) {
      const razao = escada[i]! / escada[i - 1]!;
      expect(razao, `degrau ${i}: ${escada[i - 1]} → ${escada[i]}`).toBeGreaterThan(0.4);
      expect(razao).toBeLessThanOrEqual(0.65);
    }
  });
});

describe("nenhum encaixe fica mais redondo por dentro", () => {
  /**
   * Os encaixes que a app tem, com a folga de cada um.
   *
   * Cada linha é um par que existe mesmo nos ecrãs — foram estes que a
   * medição no browser apanhou. O `.card` tem `p-4` a `p-6` conforme o ecrã;
   * fica o mais apertado, que é o que exige mais da regra.
   */
  const ENCAIXES: { onde: string; fora: string; folga: number; dentro: string }[] = [
    { onde: "campo dentro de um cartão", fora: classe("card"), folga: 16, dentro: classe("input") },
    { onde: "painel dentro de um cartão", fora: classe("card"), folga: 16, dentro: classe("painel") },
    { onde: "opção de um menu", fora: classe("menu"), folga: folgaDe(classe("menu")), dentro: classe("menu-item") },
    { onde: "cabeçalho de um menu", fora: classe("menu"), folga: folgaDe(classe("menu")), dentro: classe("menu-head") },
    {
      onde: "campo dentro de um painel",
      fora: classe("painel"),
      folga: folgaDe(classe("painel")),
      dentro: classe("painel .input"),
    },
  ];

  it.each(ENCAIXES)("$onde", ({ fora, folga, dentro }) => {
    const R = raioDe(fora);
    const ideal = idealDe(R, folga);
    expect(ideal, "folga grande de mais para a regra se aplicar").not.toBeNull();
    const r = raioDe(dentro);
    expect(
      Math.abs(r - ideal!),
      `de fora r=${R} com folga ${folga} pede ${ideal} lá dentro, e tem ${r}`,
    ).toBeLessThan(TOLERANCIA);
  });

  it("e nunca o mesmo raio do que o guarda", () => {
    // O caso que mais salta à vista, e o que a app tinha: duas curvas iguais
    // a uma distância fixa lêem-se como um erro de alinhamento.
    for (const { onde, fora, dentro } of ENCAIXES) {
      expect(raioDe(dentro), `${onde}: o mesmo raio do pai`).toBeLessThan(raioDe(fora));
    }
  });
});

describe("o painel tem nome", () => {
  it("não volta a ser escrito à mão", () => {
    /**
     * Estava copiado em sete componentes com as mesmas cinco classes, e foi
     * por isso que o raio estava errado em todos ao mesmo tempo: cada cópia
     * era uma decisão tomada outra vez, e ninguém a toma duas vezes igual.
     * Quem voltar a escrevê-lo à mão foge à escada sem dar por isso.
     */
    const ficheiros = execSync("git ls-files 'src/**/*.tsx'", { cwd: RAIZ, encoding: "utf8" })
      .split("\n")
      .filter(Boolean);
    const reincidentes = ficheiros.filter((f) =>
      /bg-panel2\/30[^"`]*\bp-4\b|\bp-4\b[^"`]*bg-panel2\/30/.test(readFileSync(join(RAIZ, f), "utf8")),
    );
    expect(
      reincidentes,
      `o painel escrito à mão em vez da classe .painel:\n${reincidentes.join("\n")}`,
    ).toEqual([]);
  });
});
