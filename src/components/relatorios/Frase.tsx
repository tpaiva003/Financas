import { formatCents } from "@/lib/domain";
import type { Pedaco } from "@/lib/domain/frase-relatorio";

/** A conclusão da página, com os montantes tapáveis um a um. */
export function Frase({ pedacos }: { pedacos: readonly Pedaco[] }) {
  return (
    <p className="max-w-[60ch] text-pretty text-lg leading-snug text-fg sm:text-xl sm:leading-snug">
      {pedacos.map((p, i) =>
        typeof p === "string" ? (
          p
        ) : (
          <span key={i} className="dinheiro whitespace-nowrap align-bottom font-semibold">{formatCents(p.cents)}</span>
        ),
      )}
    </p>
  );
}
