/**
 * Um valor em cêntimos escrito como se escreve num campo: "359,13".
 *
 * Com o ponto do `toFixed`, quem corrigia o valor sugerido ficava com uma
 * mistura de ponto e vírgula. Sem separador de milhares, para se poder emendar
 * à mão. A `normalizeMoney` do servidor lê-o de volta tal e qual.
 */
export function valorDeCampo(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}
