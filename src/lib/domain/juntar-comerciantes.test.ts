import { describe, expect, it } from "vitest";
import { identifyMerchant, suggestMerges } from "./merchants";
import {
  achatarAlcunhas,
  agruparComerciantes,
  planoDarNome,
  planoJuntar,
  planoSeparar,
  planoTirarNome,
  proporJuncoes,
  resolverAlcunhas,
  type AlcunhaGuardada,
  type PlanoDeAlcunhas,
} from "./juntar-comerciantes";

const al = (originKey: string, targetKey: string, targetName: string): AlcunhaGuardada => ({
  originKey,
  targetKey,
  targetName,
});

/** O que a base de dados fazia com o plano. */
function aplicar(rows: AlcunhaGuardada[], plano: PlanoDeAlcunhas | null): AlcunhaGuardada[] {
  if (!plano) return rows;
  const m = new Map(rows.map((r) => [r.originKey, r]));
  for (const r of plano.gravar) m.set(r.originKey, r);
  for (const k of plano.apagar) m.delete(k);
  return [...m.values()];
}

const chaveDe = (d: string, rows: AlcunhaGuardada[]) =>
  identifyMerchant(d, resolverAlcunhas(rows)).key;

describe("juntar", () => {
  it("junta e dá o mesmo nome aos dois lados", () => {
    const rows = aplicar([], planoJuntar([], ["padaria sol", "pad sol"], "padaria sol", "Padaria Sol"));
    const aliases = resolverAlcunhas(rows);
    expect(identifyMerchant("COMPRA PAD SOL 123", aliases)).toMatchObject({
      key: "padaria sol",
      label: "Padaria Sol",
    });
    expect(identifyMerchant("PADARIA SOL LDA", aliases).label).toBe("Padaria Sol");
  });

  it("não deixa cadeias: o que já estava junto vem atrás", () => {
    let rows = aplicar([], planoJuntar([], ["a a", "b b"], "b b", "B"));
    rows = aplicar(rows, planoJuntar(rows, ["b b", "c c"], "c c", "C"));
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.targetKey === "c c" && r.targetName === "C")).toBe(true);
  });

  it("não cria ciclos quando se junta ao contrário", () => {
    const rows = aplicar([], planoJuntar([], ["a a", "b b"], "b b", "B"));
    expect(planoJuntar(rows, ["b b", "a a"], "a a", "A")).toBeNull();
  });

  it("uma alcunha para um destino que já foi junto vai parar ao fim", () => {
    let rows = aplicar([], planoJuntar([], ["a a", "b b"], "b b", "B"));
    rows = aplicar(rows, planoJuntar(rows, ["c c", "a a"], "a a", "B"));
    expect(rows.find((r) => r.originKey === "c c")?.targetKey).toBe("b b");
  });
});

describe("a leitura não confia no que está guardado", () => {
  it("resolve uma cadeia deixada por duas pessoas ao mesmo tempo", () => {
    const rows = [al("a a", "b b", "B"), al("b b", "c c", "C")];
    expect(chaveDe("a a", rows)).toBe("c c");
    const aliases = resolverAlcunhas(rows);
    expect(aliases["a a"]!.label).toBe("C");
    expect(aliases["c c"]!.label).toBe("C");
  });

  it("um ciclo acaba sempre, e no mesmo sítio entre por onde se entrar", () => {
    const rows = [al("b b", "c c", "x"), al("c c", "a a", "y"), al("a a", "b b", "z")];
    for (const d of ["a a", "b b", "c c"]) expect(chaveDe(d, rows)).toBe("a a");
  });

  it("separar num ciclo separa mesmo", () => {
    const rows = [al("a a", "b b", "x"), al("b b", "a a", "y")];
    const depois = aplicar(rows, planoSeparar(rows, "b b"));
    expect(chaveDe("a a", depois)).not.toBe(chaveDe("b b", depois));
  });

  it("achatar o que já está plano não muda nada", () => {
    const rows = [al("a a", "c c", "C"), al("b b", "c c", "C"), al("c c", "c c", "C")];
    expect(achatarAlcunhas(rows)).toEqual(rows);
  });
});

describe("desfazer", () => {
  it("volta exatamente ao que era", () => {
    const rows = aplicar([], planoJuntar([], ["a a", "b b"], "b b", "B"));
    expect(aplicar(rows, planoSeparar(rows, "a a"))).toEqual([]);
  });

  it("separar um deixa os outros juntos", () => {
    let rows = aplicar([], planoJuntar([], ["a a", "b b", "c c"], "c c", "C"));
    rows = aplicar(rows, planoSeparar(rows, "a a"));
    expect(chaveDe("a a", rows)).toBe("a a");
    expect(chaveDe("b b", rows)).toBe("c c");
  });

  it("o nome que o destino tinha antes volta com a separação", () => {
    let rows = aplicar([], planoDarNome([], "b b", "Antigo"));
    rows = aplicar(rows, planoJuntar(rows, ["a a", "b b"], "b b", "Novo"));
    expect(resolverAlcunhas(rows)["b b"]!.label).toBe("Novo");
    rows = aplicar(rows, planoSeparar(rows, "a a"));
    expect(resolverAlcunhas(rows)["b b"]!.label).toBe("Antigo");
  });
});

describe("dar e tirar nome", () => {
  it("dar nome não junta nada, e tirá-lo não deixa rasto", () => {
    const rows = aplicar([], planoDarNome([], "a a", "Bonito"));
    expect(identifyMerchant("a a", resolverAlcunhas(rows))).toMatchObject({ key: "a a", label: "Bonito" });
    expect(aplicar(rows, planoTirarNome(rows, "a a", "a a"))).toEqual([]);
  });

  it("num grupo, muda o nome para todos e tirá-lo mantém a junção", () => {
    let rows = aplicar([], planoJuntar([], ["a a", "b b"], "b b", "B"));
    rows = aplicar(rows, planoDarNome(rows, "b b", "Bonito"));
    expect(resolverAlcunhas(rows)["a a"]!.label).toBe("Bonito");
    rows = aplicar(rows, planoTirarNome(rows, "b b", "b b"));
    expect(resolverAlcunhas(rows)["a a"]).toEqual({ key: "b b", label: "b b" });
  });
});

describe("marcas", () => {
  it("juntar uma marca leva todas as descrições dela", () => {
    const rows = aplicar([], planoJuntar([], ["continente", "mercado novo"], "mercado novo", "Mercado"));
    for (const d of ["CONTINENTE MODELO GAIA", "CONT BOM DIA PORTO", "COMPRA 4471 CONTINENTE"]) {
      expect(chaveDe(d, rows)).toBe("mercado novo");
    }
  });

  it("juntar palavras a uma marca não rouba despesas a outra marca", () => {
    // "LOJA ONLINE WORTEN" é da Worten: nunca esteve no grupo "loja online".
    const rows = aplicar([], planoJuntar([], ["loja online", "fnac"], "fnac", "Fnac"));
    expect(chaveDe("LOJA ONLINE 99", rows)).toBe("fnac");
    expect(chaveDe("LOJA ONLINE WORTEN", rows)).toBe("worten");
  });
});

it("texto livre não apanha propriedades do JavaScript", () => {
  expect(identifyMerchant("constructor", {}).source).toBe("words");
  expect(identifyMerchant("constructor", resolverAlcunhas([])).source).toBe("words");
});

describe("agrupar e propor", () => {
  const DESCRICOES = [
    "PADARIA CENTRAL LDA",
    "PADARIA CENTRAL",
    "PADARIA CENTRLA",
    "CONTINENTE GAIA",
    "TRANSFERENCIA",
  ];

  it("conta por grupo e deixa de fora o que não tem comerciante", () => {
    const g = agruparComerciantes(DESCRICOES, []);
    expect(g.map((x) => [x.key, x.count])).toEqual([
      ["continente", 1],
      ["padaria central", 2],
      ["padaria centrla", 1],
    ]);
  });

  it("propõe, com a que mais aparece como destino, e deixa de propor depois de junto", () => {
    const [p, ...resto] = proporJuncoes(agruparComerciantes(DESCRICOES, []));
    expect(resto).toEqual([]);
    expect(p).toMatchObject({ destino: "padaria central", nome: "Padaria Central" });
    const rows = aplicar([], planoJuntar([], p!.grupos.map((g) => g.key), p!.destino, p!.nome));
    expect(proporJuncoes(agruparComerciantes(DESCRICOES, rows))).toEqual([]);
  });

  it("uma variante nova propõe-se ao grupo inteiro, uma vez só", () => {
    const rows = [al("padaria centrla", "padaria central", "Padaria Central")];
    const p = proporJuncoes(agruparComerciantes([...DESCRICOES, "PADARIA CENTRAIL"], rows));
    expect(p).toHaveLength(1);
    expect(p[0]!.grupos.map((g) => g.key).sort()).toEqual(["padaria centrail", "padaria central"]);
  });

  it("propõe juntar uma gralha à marca, com a marca como destino", () => {
    const p = proporJuncoes(
      agruparComerciantes(["CONTINNTE", "CONTINNTE", "CONTINENTE GAIA"], []),
    );
    expect(p[0]).toMatchObject({ destino: "continente", nome: "Continente" });
  });

  it("balcões da mesma casa ficam com o nome da casa", () => {
    const [p] = proporJuncoes(agruparComerciantes(["GINJINHA FOZ", "GINJINHA AREIAS"], []));
    expect(p!.nome).toBe("Ginjinha");
  });

  it("nunca propõe duas marcas conhecidas entre si", () => {
    expect(proporJuncoes(agruparComerciantes(["MEO", "NOS SGPS", "METRO DO PORTO", "GALP", "BP PORTUGAL", "CP PORTO"], []))).toEqual([]);
  });

  it("não pergunta por sítios que só partilham o tipo de sítio", () => {
    expect(suggestMerges(["restaurante cais", "restaurante mar", "restaurante"])).toEqual([]);
    expect(suggestMerges(["bar", "barbearia silva"])).toEqual([]);
    expect(suggestMerges(["ab", "cb"])).toEqual([]);
  });
});
