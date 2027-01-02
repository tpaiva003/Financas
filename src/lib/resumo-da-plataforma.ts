import { quantos } from "./texto";

/**
 * A primeira frase da consola: está a ser usada, e há alguma coisa avariada?
 *
 * O que não se conseguiu ler diz-se, e nunca conta como zero: "0 ambientes com
 * movimento" por uma leitura falhada é o contrário do que aconteceu.
 */
export function conclusaoDaPlataforma(n: {
  ativos: number | null;
  ambientes: number | null;
  leiturasFalhadas: number;
}): string {
  const uso =
    n.ativos === null
      ? "Não consegui saber quantos ambientes têm movimento."
      : n.ativos === 0
        ? "Nenhum ambiente teve movimento nos últimos 30 dias."
        : n.ambientes === null
          ? `${quantos(n.ativos, "ambiente")} com movimento nos últimos 30 dias.`
          : `${n.ativos} de ${quantos(n.ambientes, "ambiente")} com movimento nos últimos 30 dias.`;
  const falhas =
    n.leiturasFalhadas === 0
      ? "Todas as leituras correram bem."
      : `${quantos(n.leiturasFalhadas, "leitura falhou", "leituras falharam")}.`;
  return `${uso} ${falhas}`;
}
