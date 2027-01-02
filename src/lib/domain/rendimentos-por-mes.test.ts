import { describe, expect, it } from "vitest";
import { mediaMensalDeRendimento, rendimentosPorMes } from "./rendimentos-por-mes";

const r = (date: string, amountCents: number) => ({ date, amountCents });

describe("rendimentosPorMes", () => {
  it("junta por mês, do mais recente para o mais antigo, com o total", () => {
    const g = rendimentosPorMes([r("2026-11-30", 100), r("2026-12-01", 200), r("2026-12-28", 50)]);
    expect(g.map((m) => [m.mes, m.totalCents])).toEqual([["2026-12", 250], ["2026-11", 100]]);
    expect(g[0]!.itens.map((i) => i.date)).toEqual(["2026-12-28", "2026-12-01"]);
  });

  it("não mistura o mesmo mês de anos diferentes", () => {
    expect(rendimentosPorMes([r("2025-12-01", 1), r("2026-12-01", 1)])).toHaveLength(2);
  });
});

describe("mediaMensalDeRendimento", () => {
  it("deixa de fora o mês a decorrer e os que ainda não chegaram", () => {
    expect(
      mediaMensalDeRendimento(
        [r("2026-11-10", 1000), r("2026-12-10", 2000), r("2027-01-02", 9), r("2027-02-01", 9)],
        "2027-01",
      ),
    ).toEqual({ mediaCents: 1500, meses: 2, semNada: 0 });
  });

  it("um mês sem nada conta como zero", () => {
    expect(mediaMensalDeRendimento([r("2026-10-10", 3000), r("2026-12-10", 3000)], "2027-01")).toEqual({
      mediaCents: 2000,
      meses: 3,
      semNada: 1,
    });
  });

  it("olha só para os últimos doze meses", () => {
    expect(
      mediaMensalDeRendimento([r("2024-01-10", 999999), r("2026-12-10", 1200)], "2027-01"),
    ).toEqual({ mediaCents: 100, meses: 12, semNada: 11 });
  });

  it("sem nenhum mês completo não inventa", () => {
    expect(mediaMensalDeRendimento([r("2027-01-01", 1000)], "2027-01")).toBeNull();
    expect(mediaMensalDeRendimento([], "2027-01")).toBeNull();
  });
});
