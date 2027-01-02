/**
 * A lista de moedas. Uma que venha da fonte e não esteja na lista entra nela.
 *
 * A opção vazia é de propósito: uma moeda escolhida por omissão passava por dita.
 */

import { MOEDAS_DE_AVALIACAO } from "@/lib/domain";

export function EscolherMoeda({
  id,
  valor,
  aoMudar,
  fixa = false,
  ajudaId,
  nome,
}: {
  id: string;
  valor: string;
  aoMudar: (v: string) => void;
  /** A busca já a disse: mudá-la trocava a etiqueta sem converter nada. */
  fixa?: boolean;
  ajudaId?: string;
  nome?: string;
}) {
  return (
    <select
      id={id}
      name={nome}
      value={valor}
      disabled={fixa}
      onChange={(e) => aoMudar(e.target.value)}
      aria-describedby={ajudaId}
      className="select"
    >
      <option value="">Escolhe</option>
      {valor && !(valor in MOEDAS_DE_AVALIACAO) ? <option value={valor}>{valor}</option> : null}
      {Object.entries(MOEDAS_DE_AVALIACAO).map(([codigo, extenso]) => (
        <option key={codigo} value={codigo}>
          {codigo} · {extenso}
        </option>
      ))}
    </select>
  );
}
