import { describe, expect, it } from "vitest";
import { toCents } from "./domain";
import { normalizeMoney } from "./form-helpers";
import { valorDeCampo } from "./valor-de-campo";

describe("valorDeCampo", () => {
  it("escreve com vírgula", () => {
    expect(valorDeCampo(35913)).toBe("359,13");
    expect(valorDeCampo(150000)).toBe("1500,00");
    expect(valorDeCampo(5)).toBe("0,05");
  });

  it("o servidor lê de volta o mesmo valor", () => {
    for (const c of [1, 99, 35913, 100000, 123456789]) {
      expect(toCents(Number(normalizeMoney(valorDeCampo(c))))).toBe(c);
    }
  });
});
