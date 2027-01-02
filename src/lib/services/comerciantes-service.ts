/**
 * Os comerciantes de um ambiente, lidos de fresco para uma action.
 *
 * O ecrã recebe-os do relatório, que já leu as despesas. Uma action não pode
 * confiar no que o formulário traz: volta a ler, com os olhos de quem pede, e
 * só aceita chaves que essa pessoa consegue ver.
 */

import { getRepository } from "@/lib/data";
import { agruparComerciantes, type AlcunhaGuardada, type GrupoComerciante } from "@/lib/domain";

export async function lerComerciantes(
  spaceId: string,
  viewerId: string,
): Promise<{ guardadas: AlcunhaGuardada[]; grupos: GrupoComerciante[] }> {
  const repo = getRepository();
  const [despesas, guardadas] = await Promise.all([
    repo.listExpenses({ spaceId, viewerId }),
    repo.listMerchantAliases(spaceId),
  ]);
  return {
    guardadas,
    grupos: agruparComerciantes(
      despesas.map((e) => e.description),
      guardadas,
    ),
  };
}
