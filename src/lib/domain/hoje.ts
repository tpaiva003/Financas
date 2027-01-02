/**
 * O dia de hoje, em Portugal.
 *
 * O servidor vive em UTC. No verão, entre a meia-noite e a uma, `toISOString()`
 * ainda diz ontem: uma despesa registada a essa hora ficava com a data da
 * véspera, e na noite de 30 de junho caía no mês errado.
 *
 * **Só para dias de calendário**: a data que se grava num movimento, o mês que o
 * ecrã abre, "Hoje" e "Ontem". Um instante (`created_at`, validade de um token)
 * continua em UTC, e a data de uma cotação ou de uma taxa é a da fonte.
 */

export const FUSO = "Europe/Lisbon";

const FORMATO = new Intl.DateTimeFormat("en-GB", {
  timeZone: FUSO,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** O dia "AAAA-MM-DD" em que este instante calhou em Portugal. */
export function diaEmPortugal(instante: Date | string): string {
  const partes = FORMATO.formatToParts(new Date(instante));
  const de = (tipo: string) => partes.find((p) => p.type === tipo)!.value;
  return `${de("year")}-${de("month")}-${de("day")}`;
}

export function hojeEmPortugal(): string {
  return diaEmPortugal(new Date());
}
