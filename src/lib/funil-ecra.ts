import { ETAPAS, etapaValida, type AvaliacaoNoFunil, type EtapaAvaliacao } from "@/lib/domain";

export type FaseEscolhida = EtapaAvaliacao | "todas";

/** A fase que vem no endereço. O que não se reconhece mostra tudo. */
export function lerFase(v: string | string[] | undefined): FaseEscolhida {
  return typeof v === "string" && etapaValida(v) ? v : "todas";
}

/**
 * Uma entrada por fase, na ordem do funil e mesmo que vazia.
 *
 * Dentro de cada fase, o que foi substituído por um estudo mais recente vai
 * para o fim: está lá para se poder consultar, não para ser lido primeiro.
 */
export function porFase(
  funil: readonly AvaliacaoNoFunil[],
): { fase: EtapaAvaliacao; empresas: AvaliacaoNoFunil[] }[] {
  return ETAPAS.map((fase) => {
    const daFase = funil.filter((a) => a.etapa === fase);
    return {
      fase,
      empresas: [...daFase.filter((a) => !a.substituida), ...daFase.filter((a) => a.substituida)],
    };
  });
}
