/**
 * "1 despesa", "3 despesas".
 *
 * "despesa(s)" é a app a dizer que não sabe contar, com o número ali ao lado.
 */
export function quantos(n: number, singular: string, plural = `${singular}s`): string {
  return `${n.toLocaleString("pt-PT")} ${n === 1 ? singular : plural}`;
}
