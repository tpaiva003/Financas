import Link from "next/link";
import { notFound } from "next/navigation";
import { getSpaceContext } from "@/lib/space";
import { getRepository } from "@/lib/data";
import { FUSO, TICKET_STATUS_NOTES } from "@/lib/domain";
import { AtualizaSozinho } from "@/components/AtualizaSozinho";
import { Conversa } from "@/components/Conversa";
import { PedidoResposta } from "@/components/PedidoResposta";
import { EstadoChip } from "@/components/EstadoChip";
import { Cabecalho } from "@/components/ui/Cabecalho";

export const metadata = { title: "Pedido · Rachar" };
export const dynamic = "force-dynamic";

/**
 * Um pedido de ajuda, do lado de quem o abriu.
 *
 * **Este ecrã nunca chama a leitura que traz as notas internas.** Não há aqui
 * nenhum filtro a decidir o que se mostra: a função que serve esta página não
 * as devolve de todo. Um filtro é uma linha que alguém pode apagar ao arrumar o
 * ficheiro; uma função que não sabe ler a coluna, não.
 */
export default async function PedidoPage({ params }: { params: { id: string } }) {
  const ctx = await getSpaceContext();
  const repo = getRepository();

  // Pelo id **e** pelo autor, numa consulta só.
  const pedido = await repo.getTicketDoUtilizador(params.id, ctx.user.id).catch(() => null);
  if (!pedido) notFound();

  const mensagens = await repo.listTicketMessagesPublicas(pedido.id).catch(() => null);

  return (
    <div className="estreito space-y-6">
      <AtualizaSozinho segundos={20} />

      <Cabecalho
        voltar={
          <Link href="/ajuda" className="inline-flex min-h-[2.5rem] items-center hover:text-fg">
            ← Pedidos
          </Link>
        }
        titulo={<span className="break-words">{pedido.subject}</span>}
        frase={
          <>
            {TICKET_STATUS_NOTES[pedido.status]} Aberto a{" "}
            {new Date(pedido.createdAt).toLocaleDateString("pt-PT", { timeZone: FUSO })}.
          </>
        }
        acoes={<EstadoChip status={pedido.status} />}
      />

      {mensagens === null ? (
        <p role="alert" className="card p-5 text-sm text-fg-muted">
          Não consegui ler a conversa. Tenta outra vez daqui a pouco.
        </p>
      ) : (
        <Conversa mensagens={mensagens} eu={ctx.user.id} outro="Rachar" />
      )}

      {pedido.status === "fechado" ? (
        <p className="card p-5 text-sm text-fg-muted">
          Este pedido foi encerrado. Se o assunto voltou,{" "}
          <Link href="/ajuda" className="text-marca-tinta underline underline-offset-4">
            abre um novo
          </Link>
          .
        </p>
      ) : (
        <PedidoResposta ticketId={pedido.id} />
      )}
    </div>
  );
}
