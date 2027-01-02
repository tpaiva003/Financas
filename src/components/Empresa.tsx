/**
 * Quem está por trás da Rachar, num sítio só.
 *
 * Um site que pede palavra-chave e fala de dinheiro sem dizer de quem é parece
 * suspeito, a pessoas e a filtros de rede. São os dados já publicados nos
 * termos e na privacidade; se mudarem, mudam lá também.
 */
export const EMPRESA = "Desperta Dedicação Unipessoal Lda.";

export function Empresa({ className = "" }: { className?: string }) {
  return (
    <address className={`text-[0.8125rem] not-italic leading-relaxed text-fg-muted ${className}`}>
      A Rachar é da {EMPRESA}, NIF 514089784.
      <br />
      Praceta Alferes Pereira 210, 4400-099 Vila Nova de Gaia.
    </address>
  );
}
