import { describe, expect, it } from "vitest";
import { parseAmountCents } from "./form-helpers";
import { parseMoneyToCents } from "./money-input";

/**
 * O formulário mostra a parte de cada um com esta função e grava com a do
 * servidor. Se leem o mesmo texto de maneiras diferentes, o ecrã mostra uma
 * divisão e fica gravada outra.
 */
describe("parseMoneyToCents", () => {
  it("lê o mesmo que o servidor vai gravar", () => {
    for (const s of ["12,34", "12.34", "1.234,56", "1,234.56", "1 234,56", "1.234.567,89", "1,234,567.89", "7"]) {
      expect(parseMoneyToCents(s), s).toBe(parseAmountCents(s));
    }
  });

  it("aceita negativos e devolve zero ao que não é número", () => {
    expect(parseMoneyToCents("-1,234.56")).toBe(-123_456);
    expect(parseMoneyToCents("")).toBe(0);
    expect(parseMoneyToCents("abc")).toBe(0);
  });
});
