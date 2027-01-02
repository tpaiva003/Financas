/** Como o património escreve tempos e percentagens. Funções puras, com testes. */

import { formatMonths } from "@/lib/domain";

/** "2054-05" lido como se fala. */
export function mesEAno(ym: string | null): string {
  if (!ym) return "-";
  return new Date(`${ym}-01T00:00:00Z`).toLocaleDateString("pt-PT", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** "2029-01-01" lido como se fala. */
export function diaPorExtenso(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("pt-PT", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** "3,35%", "2,6%", "4%": só as casas que dizem alguma coisa. */
export function pct(n: number): string {
  return `${String(Number(n.toFixed(2))).replace(".", ",")}%`;
}

/** Uma variação, sempre com sinal: "+7,3%". */
export function pctComSinal(n: number, casas = 1): string {
  return `${n >= 0 ? "+" : ""}${n.toFixed(casas).replace(".", ",")}%`;
}

/**
 * Anos como se dizem: "6 anos", "6,5 anos", "1 ano".
 *
 * "6.0 anos" promete uma precisão que a conta não tem. Abaixo de um ano
 * diz-se em meses, que "0,3 anos" ninguém sabe o que é.
 */
export function anosPorExtenso(anos: number): string {
  if (anos <= 0) return "agora";
  const meses = Math.max(1, Math.round(anos * 12));
  if (meses < 12) return formatMonths(meses);
  const n = Math.round(anos * 10) / 10;
  return `${String(n).replace(".", ",")} ${n === 1 ? "ano" : "anos"}`;
}
