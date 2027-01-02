/**
 * Datas escritas como se dizem: "dezembro de 2026", "5 de janeiro".
 *
 * Sempre em UTC: "2026-12-01" lido na hora local de quem está a oeste de
 * Greenwich dava novembro, e o servidor e o browser escreviam coisas diferentes.
 */

/** "2026-12" → "dezembro de 2026". */
export function nomeDoMes(mes: string): string {
  return new Date(`${mes}-01T00:00:00Z`).toLocaleDateString("pt-PT", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** "2027-01-05" → "5 de janeiro"; o ano só aparece quando não é o de hoje. */
export function diaPorExtenso(iso: string, hoje: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("pt-PT", {
    day: "numeric",
    month: "long",
    ...(iso.slice(0, 4) === hoje.slice(0, 4) ? {} : { year: "numeric" }),
    timeZone: "UTC",
  });
}
