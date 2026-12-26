import { normalizeMoney } from "./form-helpers";

/**
 * Conversão de texto monetário para cêntimos, no cliente. Devolve 0 se não for
 * número.
 *
 * Lê o texto com a mesma função do servidor, e tem de ser assim: o formulário
 * mostra a parte de cada um antes de gravar, e com regras próprias "1,234.56"
 * aparecia no ecrã como 1,23 € e gravava-se como 1234,56 €.
 */
export function parseMoneyToCents(s: string): number {
  const n = Number(normalizeMoney(s ?? ""));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

/** O mesmo em euros, com `null` para o que não é número. Vazio também é `null`. */
export function parseMoneyInput(s: string): number | null {
  const t = String(normalizeMoney(s ?? "")).trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
