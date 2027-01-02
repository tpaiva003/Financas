/**
 * Partir uma importação em blocos.
 *
 * Cada bloco é uma escrita só na base de dados, e uma escrita só ou entra
 * inteira ou não entra. É isso que permite dizer, quando alguma coisa falha,
 * quantas linhas entraram e quantas faltam.
 */

/**
 * Quantas linhas vão em cada escrita.
 *
 * Cem é folgado para um extrato (um mês cabe num ou dois blocos) e ainda deixa
 * a verificação por UID caber num endereço: os UIDs vão no URL do pedido.
 */
export const LINHAS_POR_BLOCO = 100;

/**
 * Corta uma lista **já ordenada** em blocos, sem separar linhas vizinhas com a
 * mesma chave.
 *
 * A chave é o que não pode ficar partido se a importação parar entre dois
 * blocos. Num extrato é o dia: a app propõe "importar desde" o dia seguinte ao
 * último que entrou, e um dia a meio ficava com despesas que essa proposta
 * nunca mais ia buscar. Só se parte uma chave quando ela sozinha não cabe num
 * bloco.
 */
export function emBlocos<T>(
  itens: readonly T[],
  tamanho: number,
  chave: (item: T) => string,
): T[][] {
  const blocos: T[][] = [];
  let de = 0;
  while (de < itens.length) {
    let ate = Math.min(de + tamanho, itens.length);
    if (ate < itens.length) {
      let corte = ate;
      while (corte > de && chave(itens[corte]!) === chave(itens[corte - 1]!)) corte -= 1;
      if (corte > de) ate = corte;
    }
    blocos.push(itens.slice(de, ate));
    de = ate;
  }
  return blocos;
}
