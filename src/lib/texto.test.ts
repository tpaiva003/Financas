import { describe, expect, it } from "vitest";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { quantos } from "./texto";

describe("quantos", () => {
  it("conta como se fala", () => {
    expect(quantos(1, "despesa")).toBe("1 despesa");
    expect(quantos(0, "despesa")).toBe("0 despesas");
    expect(quantos(2, "mês", "meses")).toBe("2 meses");
  });

  it("ninguém escreve o plural entre parêntesis", () => {
    // Nos ecrãs e nas mensagens das ações, não nos comentários.
    const culpados = execSync("git ls-files -co --exclude-standard 'src/**/*.tsx' 'src/**/*.ts' ':!*.test.ts'", { encoding: "utf8" })
      .split("\n")
      .filter(Boolean)
      .flatMap((f) =>
        readFileSync(f, "utf8")
          .split("\n")
          .map((l, i) => ({ l, onde: `${f}:${i + 1}` }))
          .filter(({ l }) => !/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(l))
          .filter(({ l, onde }) => onde.includes(".tsx:") || /["`]/.test(l))
          .filter(({ l }) => /[a-zà-ú]\((s|es|a|ns|ões)\)/.test(l.replace(/\b(set|use|get)\w*\(s\)|=> *\w+\(\w\)|\w+\.\w+\(\w\)/g, "")))
          // Depois de um número (`${n} `) é sempre texto; no resto pode ser uma chamada.
          .filter(({ l }) => /\} [\wà-ú]+\((s|es|a|ns|ões)\)/.test(l) || !/[=(!{ .]\w+\((s|a|es)\)[,;) .}&|]/.test(l))
          .map(({ onde, l }) => `${onde}: ${l.trim().slice(0, 80)}`),
      );
    expect(culpados).toEqual([]);
  });
});
