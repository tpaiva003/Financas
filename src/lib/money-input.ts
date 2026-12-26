import { normalizeAmount } from "./form-helpers";

/**
 * Conversão de texto monetário para cêntimos, no cliente. Devolve 0 se não for
 * número.
 *
 * Lê o texto com a mesma função do servidor, e tem de ser assim: o formulário
 * mostra a parte de cada um antes de gravar, e com regras próprias "1,234.56"
 * aparecia no ecrã como 1,23 € e gravava-se como 1234,56 €.
 */
export function parseMoneyToCents(s: string): number {
  const n = Number(normalizeAmount(s ?? ""));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}
