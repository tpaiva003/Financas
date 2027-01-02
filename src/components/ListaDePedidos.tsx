import Link from "next/link";
import { FUSO, type TicketStatus } from "@/lib/domain";
import { Icone } from "./ui/Icones";

/** Um grupo de pedidos de ajuda, dos dois lados. Sem pedidos, não se desenha. */
export function ListaDePedidos({
  titulo,
  base,
  pedidos,
  estado,
}: {
  titulo: string;
  /** Onde vive cada pedido: "/ajuda" ou "/mensagens/pedidos". */
  base: string;
  pedidos: { id: string; subject: string; status: TicketStatus; updatedAt: string; quem?: string }[];
  estado: (s: TicketStatus) => React.ReactNode;
}) {
  if (pedidos.length === 0) return null;
  return (
    <section>
      <h2 className="label">{titulo}</h2>
      <ul className="card divide-y divide-hair2 overflow-hidden">
        {pedidos.map((p) => (
          <li key={p.id}>
            <Link
              href={`${base}/${p.id}`}
              className="flex min-h-[3.75rem] items-center gap-3 px-4 py-3 transition-colors hover:bg-panel2/50 sm:px-5"
            >
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 break-words text-[0.9375rem] font-medium text-fg">{p.subject}</span>
                <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8125rem] text-fg-muted">
                  {estado(p.status)}
                  {p.quem ? <span className="min-w-0 break-words">{p.quem}</span> : null}
                  <span>
                    {new Date(p.updatedAt).toLocaleDateString("pt-PT", {
                      timeZone: FUSO,
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </span>
                </span>
              </span>
              <Icone nome="seta" tamanho={16} className="shrink-0 text-fg-faint" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
