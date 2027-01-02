import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { isAdmin } from "@/lib/users";
import { getRepository } from "@/lib/data";
import { FUSO } from "@/lib/domain";
import { nomesDasContas } from "@/lib/nome-das-contas";
import { ESTADO_PARA_A_EQUIPA } from "@/lib/pedidos-por-responder";
import { AtualizaSozinho } from "@/components/AtualizaSozinho";
import { Conversa } from "@/components/Conversa";
import { PedidoResposta } from "@/components/PedidoResposta";
import { Cabecalho } from "@/components/ui/Cabecalho";

export const metadata = { title: "Pedido · Rachar" };
export const dynamic = "force-dynamic";

/**
 * Um pedido de ajuda, do lado de quem responde.
 *
 * É o único ecrã que lê `listTicketMessagesTodas`, e por isso o único onde as
 * notas internas aparecem.
 */
export default async function PedidoAdminPage({ params }: { params: { id: string } }) {
  const user = await requireUser();
  if (!isAdmin(user.id)) redirect("/dashboard");

  const repo = getRepository();
  const pedido = await repo.getTicket(params.id).catch(() => null);
  if (!pedido) notFound();

  const [mensagens, espaco, nomes] = await Promise.all([
    repo.listTicketMessagesTodas(pedido.id).catch(() => null),
    repo.getSpace(pedido.spaceId).catch(() => null),
    nomesDasContas(),
  ]);
  const quem = nomes.get(pedido.createdBy) ?? pedido.createdBy;

  return (
    <div className="estreito space-y-6">
      <AtualizaSozinho segundos={30} />

      <Cabecalho
        voltar={
          <Link href="/mensagens?pedidos=1" className="inline-flex min-h-[2.5rem] items-center hover:text-fg">
            ← Pedidos
          </Link>
        }
        titulo={<span className="break-words">{pedido.subject}</span>}
        frase={
          <span className="break-words">
            {quem}, no ambiente {espaco?.name ?? pedido.spaceId}. Aberto a{" "}
            {new Date(pedido.createdAt).toLocaleDateString("pt-PT", { timeZone: FUSO })}.
          </span>
        }
        acoes={
          <span className={`chip ${pedido.status === "novo" ? "border-warn/50 text-warn" : ""}`}>
            {ESTADO_PARA_A_EQUIPA[pedido.status]}
          </span>
        }
      />

      {mensagens === null ? (
        <p role="alert" className="card p-5 text-sm text-fg-muted">
          Não consegui ler a conversa. Tenta outra vez daqui a pouco.
        </p>
      ) : (
        <Conversa mensagens={mensagens} eu={user.id} outro={quem} />
      )}

      <PedidoResposta ticketId={pedido.id} admin />
    </div>
  );
}
