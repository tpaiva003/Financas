import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { diaEmPortugal, hojeEmPortugal } from "./hoje";

afterEach(() => vi.useRealTimers());

describe("o dia em Portugal", () => {
  it("no verão, a meia-noite e meia já é o dia seguinte ao de UTC", () => {
    expect(diaEmPortugal("2026-06-30T23:30:00Z")).toBe("2026-07-01");
    expect(diaEmPortugal("2026-06-30T22:59:59Z")).toBe("2026-06-30");
  });

  it("no inverno coincide com UTC", () => {
    expect(diaEmPortugal("2026-01-15T23:59:59Z")).toBe("2026-01-15");
    expect(diaEmPortugal("2026-01-16T00:00:00Z")).toBe("2026-01-16");
  });

  it("vira o ano à meia-noite", () => {
    expect(diaEmPortugal("2026-12-31T23:59:59Z")).toBe("2026-12-31");
    expect(diaEmPortugal("2027-01-01T00:00:00Z")).toBe("2027-01-01");
  });

  it("acompanha as duas mudanças da hora", () => {
    // 29 de março e 25 de outubro de 2026.
    expect(diaEmPortugal("2026-03-28T23:30:00Z")).toBe("2026-03-28");
    expect(diaEmPortugal("2026-03-29T23:30:00Z")).toBe("2026-03-30");
    expect(diaEmPortugal("2026-10-24T23:30:00Z")).toBe("2026-10-25");
    expect(diaEmPortugal("2026-10-25T23:30:00Z")).toBe("2026-10-25");
  });

  it("hoje é o dia do relógio", () => {
    vi.useFakeTimers({ now: new Date("2026-08-01T23:15:00Z"), toFake: ["Date"] });
    expect(hojeEmPortugal()).toBe("2026-08-02");
  });
});

describe("nenhum ecrã nem action volta a cortar o dia em UTC", () => {
  it("em src/app e src/components", () => {
    const culpados = ["src/app", "src/components"].flatMap((pasta) =>
      readdirSync(join(process.cwd(), pasta), { recursive: true, encoding: "utf8" })
        .filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f))
        .filter((f) =>
          /new Date\(\)\s*\.toISOString\(\)\s*\.slice/.test(readFileSync(join(process.cwd(), pasta, f), "utf8")),
        ),
    );
    expect(culpados).toEqual([]);
  });
});
