import { describe, expect, it } from "vitest";
import { montarFunil, type AvaliacaoResumo, type EtapaAvaliacao } from "@/lib/domain";
import { lerFase, porFase } from "./funil-ecra";

const linha = (id: string, nome: string, etapa: EtapaAvaliacao, data: string): AvaliacaoResumo => ({
  id,
  nome,
  etapa,
  data,
  simbolo: null,
  dataDoEstudo: null,
  precoPonderadoCents: null,
  precoNaAlturaCents: null,
  upsidePct: null,
  notas: null,
});

describe("funil por fase", () => {
  const fases = porFase(
    montarFunil(
      [
        linha("velha", "Alfa", "radar", "2026-03-01"),
        linha("nova", "Alfa", "estudo", "2026-05-01"),
        linha("beta", "Beta", "radar", "2026-01-01"),
      ],
      "2026-06-01",
    ),
  );

  it("traz as cinco fases, também as vazias, pela ordem do funil", () => {
    expect(fases.map((f) => f.fase)).toEqual(["radar", "estudo", "esperar", "comprada", "arquivada"]);
    expect(fases[2]!.empresas).toEqual([]);
  });

  it("o que foi substituído vai para o fim, mesmo sendo mais recente", () => {
    expect(fases[0]!.empresas.map((a) => a.id)).toEqual(["beta", "velha"]);
  });

  it("uma fase que não existe no endereço mostra tudo", () => {
    expect(lerFase("estudo")).toBe("estudo");
    expect(lerFase("inventada")).toBe("todas");
    expect(lerFase(["estudo"])).toBe("todas");
    expect(lerFase(undefined)).toBe("todas");
  });
});
