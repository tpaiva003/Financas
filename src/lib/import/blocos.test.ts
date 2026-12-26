import { describe, expect, it } from "vitest";
import { emBlocos } from "./blocos";

const porDia = (dias: string[], tamanho: number) => emBlocos(dias, tamanho, (d) => d);

describe("emBlocos", () => {
  it("não perde nem repete nenhuma linha, e respeita o tamanho", () => {
    const itens = Array.from({ length: 257 }, (_, i) => i);
    const blocos = emBlocos(itens, 100, String);
    expect(blocos.map((b) => b.length)).toEqual([100, 100, 57]);
    expect(blocos.flat()).toEqual(itens);
  });

  it("um dia não fica partido entre dois blocos", () => {
    expect(porDia(["a", "a", "b", "b", "b", "c"], 4)).toEqual([
      ["a", "a"],
      ["b", "b", "b", "c"],
    ]);
  });

  it("um dia que não cabe num bloco parte-se, em vez de não acabar nunca", () => {
    expect(porDia(["a", "a", "a", "a", "a"], 2)).toEqual([["a", "a"], ["a", "a"], ["a"]]);
  });

  it("o corte exato num dia novo não encolhe o bloco", () => {
    expect(porDia(["a", "a", "b", "b"], 2)).toEqual([["a", "a"], ["b", "b"]]);
  });

  it("sem linhas não há blocos", () => {
    expect(porDia([], 100)).toEqual([]);
  });
});
