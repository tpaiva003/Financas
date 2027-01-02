import { describe, expect, it } from "vitest";
import { analisarPatrimonio } from "./analise-patrimonio";
import { buildAverages } from "./averages";
import { buildMonthComparison, type BaselineMode, type ReportExpense } from "./reports";
import { carteiraPorSetor } from "./setores";
import {
  conclusaoDaCarteira,
  conclusaoDaEvolucao,
  conclusaoDoCrescimento,
  conclusaoDasMedias,
  conclusaoDoMes,
  emTexto,
  mesesSeguidos,
  mesPorExtenso,
  rotulosDosMeses,
  topoDoEixo,
  variacao,
} from "./frase-relatorio";

const CATEGORIAS = [
  { id: "sup", name: "Supermercado" },
  { id: "casa", name: "Casa" },
];
const d = (transactionDate: string, euros: number, categoryId = "sup"): ReportExpense => ({
  transactionDate,
  amountCents: euros * 100,
  categoryId,
});
/** O `Intl` separa o euro com um espaço que não quebra. */
const limpo = (s: string) => s.replace(/\u00a0/g, " ");
const frase = (
  despesas: ReportExpense[],
  {
    modo = "previous" as BaselineMode,
    dia = null as number | null,
    hoje = "2026-08-18",
    varios = true,
  } = {},
) => {
  const c = buildMonthComparison(despesas, CATEGORIAS, 3, modo, dia);
  const f = conclusaoDoMes(c, { hoje, varios });
  return f && limpo(emTexto(f));
};

describe("a conclusão de Em que gasto", () => {
  it("com o mês a meio, diz até que dia e compara até ao mesmo dia", () => {
    const r = frase(
      [d("2026-07-05", 100), d("2026-07-06", 100, "casa"), d("2026-07-30", 900), d("2026-08-04", 126), d("2026-08-05", 50, "casa")],
      { dia: 18 },
    );
    expect(r).toBe(
      "Gastaram 176,00 € em agosto até dia 18, menos 12% do que em julho até ao mesmo dia. Supermercado foi o que mais subiu.",
    );
  });

  it("os montantes vêm separados do texto, para se poderem tapar", () => {
    const c = buildMonthComparison([d("2026-08-04", 50)], CATEGORIAS);
    const f = conclusaoDoMes(c, { hoje: "2026-08-18", varios: true })!;
    expect(f.filter((p) => typeof p !== "string")).toEqual([{ cents: 5000 }]);
    expect(f.filter((p) => typeof p === "string").join("")).not.toMatch(/€/);
  });

  it("escreve o ano quando o mês não é deste ano", () => {
    const r = frase([d("2026-07-05", 100), d("2026-07-05", 10, "casa"), d("2026-08-04", 50), d("2026-08-04", 5, "casa")], { hoje: "2027-01-02" });
    expect(r).toBe("Gastaram 55,00 € em agosto de 2026, menos 50% do que em julho. Supermercado foi o que mais desceu.");
  });

  it("compara com o mesmo mês do ano passado e com a média", () => {
    const despesas = [d("2025-08-04", 100), d("2026-06-04", 100), d("2026-07-04", 300), d("2026-08-04", 200)];
    expect(frase(despesas, { modo: "yoy" })).toBe("Gastaram 200,00 € em agosto, mais 100% do que em agosto de 2025.");
    expect(frase(despesas, { modo: "average" })).toContain("mais 20% do que a média dos 3 meses anteriores.");
  });

  it("sem nada com que comparar, di-lo em vez de inventar uma subida", () => {
    const despesas = [d("2026-06-04", 100), d("2026-08-04", 200)];
    expect(frase(despesas)).toBe("Gastaram 200,00 € em agosto. No mês anterior não há despesas para comparar.");
    expect(frase(despesas, { modo: "yoy" })).toBe(
      "Gastaram 200,00 € em agosto. De agosto de 2025 não há despesas para comparar.",
    );
    expect(frase([d("2026-08-04", 200)], { modo: "average" })).toContain("Ainda não há meses anteriores");
    expect(frase([])).toBeNull();
  });

  it("uma percentagem que já não se lê passa a euros", () => {
    expect(frase([d("2026-07-04", 10), d("2026-08-04", 210)])).toContain("mais 200,00 € do que em julho.");
    // O mês anterior existe, mas até ao dia 2 ainda não tinha nada.
    expect(frase([d("2026-07-20", 10), d("2026-08-01", 30)], { dia: 2 })).toContain(
      "mais 30,00 € do que em julho até ao mesmo dia.",
    );
  });

  it("uma devolução no mês passado não faz a categoria subir", () => {
    const r = frase([d("2026-07-04", 100), d("2026-07-05", -15, "casa"), d("2026-08-04", 50)]);
    expect(r).toMatch(/Supermercado foi o que mais desceu\.$/);
  });

  it("trata igual, quase igual, devoluções e quem está sozinho", () => {
    expect(frase([d("2026-07-04", 100), d("2026-08-04", 100)])).toBe("Gastaram 100,00 € em agosto, o mesmo que em julho.");
    expect(frase([d("2026-07-04", 1000), d("2026-08-04", 1001)])).toContain("quase o mesmo que em julho.");
    expect(frase([d("2026-07-04", 100), d("2026-08-04", -20)])).toBe(
      "As devoluções passaram as despesas em agosto, em 20,00 €.",
    );
    expect(frase([d("2026-07-04", 100), d("2026-08-04", 50)], { varios: false })).toMatch(/^Gastaste/);
  });
});

describe("a conclusão das Categorias", () => {
  it("com o mês a meio, a média conta só até ao mesmo dia", () => {
    const linha = (date: string, euros: number) => ({ key: "s", label: "cafés", date, amountCents: euros * 100 });
    const a = buildAverages(
      [linha("2026-06-02", 50), linha("2026-06-28", 400), linha("2026-07-02", 50), linha("2026-08-03", 75)],
      { windowMonths: 3, throughDay: 10 },
    );
    expect(limpo(emTexto(conclusaoDasMedias(a, { hoje: "2026-08-10", varios: true })!))).toBe(
      "Gastaram 75,00 € em agosto até dia 10, mais 50% do que a média dos 2 meses anteriores até ao mesmo dia.",
    );
  });
});

describe("variacao", () => {
  it("só dá percentagem quando há base positiva", () => {
    expect(variacao(150, 100)).toMatchObject({ seta: "↑", texto: "50%" });
    expect(variacao(50, 100)).toMatchObject({ seta: "↓", texto: "50%" });
    expect(variacao(100, 100).texto).toBe("igual");
    expect(variacao(100, 0).texto).toBe("novo");
    expect(variacao(0, -500).texto).toBe("sem gastos");
  });
});

describe("os meses do gráfico", () => {
  const p = (ym: string, totalCents: number) => ({ ym, label: ym, totalCents });

  it("um mês sem despesas vale zero e não desaparece, mesmo na passagem do ano", () => {
    const m = mesesSeguidos([p("2025-11", 100), p("2026-02", 200)]);
    expect(m.map((x) => [x.ym, x.totalCents])).toEqual([
      ["2025-11", 100],
      ["2025-12", 0],
      ["2026-01", 0],
      ["2026-02", 200],
    ]);
    expect(mesesSeguidos([])).toEqual([]);
  });

  it("o eixo acaba num número redondo, por cima do maior valor", () => {
    expect(topoDoEixo(51015)).toBe(60000);
    expect(topoDoEixo(124000)).toBe(150000);
    expect(topoDoEixo(40000)).toBe(40000);
    expect(topoDoEixo(0)).toBe(200);
  });

  it("o mês mais recente tem sempre nome, e o ano não se atropela", () => {
    const r = rotulosDosMeses(mesesSeguidos([p("2025-09", 1), p("2026-08", 1)]).map((m) => m.ym));
    expect(r.at(-1)!.mes).toBe("ago");
    expect(r.filter((x) => x.mes)).toHaveLength(6);
    expect(r.flatMap((x) => x.ano ?? [])).toEqual(["2025", "2026"]);
    expect(rotulosDosMeses(["2025-12", "2026-01"]).map((x) => x.ano)).toEqual([null, "2026"]);
  });

  it("a evolução diz o costume e o mês mais caro, sem o que vai a meio", () => {
    const meses = [p("2026-06", 10000), p("2026-07", 30000), p("2026-08", 100)];
    const f = conclusaoDaEvolucao(meses, { hoje: "2026-08-02", varios: true, emCurso: "2026-08" })!;
    expect(limpo(emTexto(f))).toBe(
      "Gastaram em média 200,00 € por mês, em 2 meses completos. O mais caro foi julho, com 300,00 €.",
    );
    expect(conclusaoDaEvolucao(meses.slice(1), { hoje: "2026-08-02", varios: true, emCurso: "2026-08" })).toBeNull();
  });

  it("escreve o mês por extenso", () => {
    expect(mesPorExtenso("2026-03", "2026-08-01")).toBe("março");
    expect(mesPorExtenso("2025-03", "2026-08-01")).toBe("março de 2025");
  });
});

describe("a conclusão da Carteira", () => {
  const posicao = (id: string, setor: string | null, valor: number, custo: number) => ({
    id, nome: id, setor, valorCents: valor * 100, custoCents: custo * 100, reforcoCents: custo * 100,
  });
  const ler = (...p: ReturnType<typeof posicao>[]) => {
    const f = conclusaoDaCarteira(carteiraPorSetor(p));
    return f && limpo(emTexto(f));
  };

  it("diz quanto vale, quanto ganhou e o maior setor a sério", () => {
    expect(ler(posicao("a", "Technology", 30, 20), posicao("b", null, 80, 80))).toBe(
      "Os 2 investimentos valem 110,00 €, mais 10% do que custaram. Do que está classificado, o maior setor é Tecnologia, com 27,3% do valor.",
    );
    expect(ler(posicao("a", "Technology", 90, 100))).toBe("O teu investimento vale 90,00 €, menos 10% do que custou.");
    expect(ler(posicao("a", "Technology", 80, 80), posicao("b", null, 20, 20))).toContain("custaram. O maior setor é Tecnologia");
    expect(ler()).toBeNull();
  });

  it("com uma posição sem custo, não inventa um ganho", () => {
    expect(ler(posicao("a", "Energy", 30, 20), posicao("b", null, 80, 0))).toMatch(/^Os 2 investimentos valem 110,00 €\. /);
  });

  it("o crescimento só fala de meses medidos", () => {
    const pontos = [
      { mes: "2026-05", netCents: 0, estimado: true },
      { mes: "2026-06", netCents: 10000 },
      { mes: "2026-07", netCents: 8000 },
      { mes: "2026-08", netCents: 14000 },
    ];
    expect(limpo(emTexto(conclusaoDoCrescimento(analisarPatrimonio(pontos, []))!))).toBe(
      "Em 2 meses medidos, o património cresceu 20,00 € por mês, em média.",
    );
    expect(conclusaoDoCrescimento(analisarPatrimonio(pontos.slice(0, 2), []))).toBeNull();
  });
});
