/**
 * Quanto cabe a uma pessoa nesta divisão, dito como se lê.
 *
 * Num rendimento mostra-se o que cada um **recebe**, em euros positivos: um
 * "−70,00 €" ao lado de "70%" lia-se como uma dívida, quando é dinheiro a
 * entrar. Numa despesa fica sem verbo, porque a quota-parte é o que cada um
 * suporta e não o que paga, e quem pagou é independente de como se divide.
 */

import { formatCents } from "@/lib/domain";
import { Avatar } from "@/components/ui/Avatar";

export function QuotaLida({
  id,
  nome,
  pct,
  cents,
  verbo,
}: {
  id: string;
  nome: string;
  /** Só na divisão por percentagem, onde é o que se está a escolher. */
  pct?: number;
  cents: number;
  /** O verbo a pôr antes do valor, ou `null` para o deixar nu (despesa). */
  verbo: string | null;
}) {
  return (
    <li className="flex items-center justify-between gap-3 text-sm">
      <span className="flex min-w-0 items-center gap-2 text-fg">
        <Avatar id={id} nome={nome} className="h-6 w-6 text-[0.75rem]" />
        <span className="min-w-0">{nome}</span>
        {pct !== undefined ? <span className="font-mono text-fg-muted">{pct}%</span> : null}
      </span>
      <span className="shrink-0 text-fg-muted">
        {verbo ? `${verbo} ` : ""}
        <span className="dinheiro font-mono font-medium tnum text-fg">
          {formatCents(verbo ? Math.abs(cents) : cents)}
        </span>
      </span>
    </li>
  );
}
