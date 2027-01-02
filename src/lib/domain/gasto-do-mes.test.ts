import { describe, expect, it } from "vitest";
import { gastoDoMes } from "./gasto-do-mes";
import type { Expense } from "./types";

const d = (data: string, cents: number, extra: Partial<Expense> = {}): Expense =>
  ({
    id: `${data}-${cents}`,
    transactionDate: data,
    amountCents: cents,
    kind: "shared",
    status: "confirmed",
    ...extra,
  }) as unknown as Expense;

describe("gastoDoMes", () => {
  it("compara com o mês passado só até ao mesmo dia", () => {
    const g = gastoDoMes(
      [d("2026-08-03", 5000), d("2026-07-10", 3000), d("2026-07-11", 90000)],
      "2026-08-10",
    );
    expect(g).toMatchObject({
      totalCents: 5000,
      anteriorCents: 3000,
      diferencaCents: 2000,
      ateAoDia: 10,
    });
  });

  it("no último dia do mês compara os meses inteiros", () => {
    const g = gastoDoMes([d("2026-02-28", 100), d("2026-01-31", 700)], "2026-02-28");
    expect(g.ateAoDia).toBeNull();
    expect(g.diferencaCents).toBe(-600);
  });

  it("um mês ainda sem despesas é zero, e não o último que as teve", () => {
    const g = gastoDoMes([d("2026-08-20", 5000)], "2026-09-01");
    expect(g.ym).toBe("2026-09");
    expect(g.totalCents).toBe(0);
  });

  it("sem despesas no mês passado não há comparação nenhuma", () => {
    const g = gastoDoMes([d("2026-08-01", 5000), d("2026-06-01", 100)], "2026-08-10");
    expect(g.anteriorCents).toBeNull();
    expect(g.diferencaCents).toBeNull();
  });

  it("a série tem os meses seguidos, com zero nos vazios e a atravessar o ano", () => {
    const g = gastoDoMes([d("2027-01-02", 100), d("2026-11-05", 300)], "2027-01-02", 4);
    expect(g.serie.map((p) => [p.ym, p.totalCents])).toEqual([
      ["2026-10", 0],
      ["2026-11", 300],
      ["2026-12", 0],
      ["2027-01", 100],
    ]);
  });

  it("deixa de fora o que está por confirmar, por aprovar, recusado ou apagado", () => {
    const g = gastoDoMes(
      [
        d("2026-08-01", 100),
        d("2026-08-01", 200, { status: "pending" }),
        d("2026-08-01", 400, { approvalStatus: "pending" }),
        d("2026-08-01", 800, { approvalStatus: "rejected" }),
        d("2026-08-01", 1600, { deletedAt: "2026-08-02" }),
      ],
      "2026-08-10",
    );
    expect(g.totalCents).toBe(100);
  });
});
