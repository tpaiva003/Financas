import { getSpaceContext } from "@/lib/space";
import { getRepository } from "@/lib/data";
import { quantos } from "@/lib/texto";
import { separarPedidos } from "@/lib/pedidos-por-responder";
import { EstadoChip } from "@/components/EstadoChip";
import { AtualizaSozinho } from "@/components/AtualizaSozinho";
import { ListaDePedidos } from "@/components/ListaDePedidos";
import { NovoPedido } from "@/components/NovoPedido";
import { Cabecalho } from "@/components/ui/Cabecalho";
import { Vazio } from "@/components/ui/Vazio";

export const metadata = { title: "Ajuda · Rachar" };
export const dynamic = "force-dynamic";

/**
 * Os pedidos de ajuda de quem está a ver.
 *
 * **Só os dele.** Nem os dos outros participantes do mesmo ambiente: um pedido
 * leva lá dentro o que a pessoa quiser escrever, incluindo coisas que ela não
 * diria à frente de quem divide as despesas com ela. A verificação vai na
 * consulta, não num `if` depois de ler.
 */
export default async function AjudaPage() {
  const ctx = await getSpaceContext();
  const pedidos = await getRepository().listTicketsDoUtilizador(ctx.user.id).catch(() => null);
  const { porResponder, aEspera, terminados } = separarPedidos(pedidos ?? [], "pessoa");

  const frase =
    porResponder.length > 0
      ? `${quantos(porResponder.length, "pedido espera", "pedidos esperam")} por uma resposta tua.`
      : aEspera.length > 0
        ? `${quantos(aEspera.length, "pedido")} em andamento. A resposta aparece aqui.`
        : "Algo não bate certo, ou falta alguma coisa? Escreve, e a resposta aparece aqui.";

  const chip = (s: Parameters<typeof EstadoChip>[0]["status"]) => <EstadoChip status={s} />;

  return (
    <div className="max-w-3xl space-y-6">
      {/* O estado muda do outro lado, e quem está à espera não tem de
          recarregar para o saber. */}
      <AtualizaSozinho segundos={30} />

      <Cabecalho titulo="Ajuda" frase={frase} acoes={<NovoPedido />} />

      {pedidos === null ? (
        <p role="alert" className="card p-5 text-sm text-fg-muted">
          Não consegui ler os teus pedidos. Não quer dizer que não tenhas nenhum. Tenta outra vez
          daqui a pouco.
        </p>
      ) : pedidos.length === 0 ? (
        <Vazio icone="ajuda" titulo="Ainda não fizeste nenhum pedido">
          <p>
            Serve para um número que parece errado, um ficheiro que não entrou, uma dúvida ou uma
            ideia. Os pedidos ficam nesta página, com o estado e a conversa.
          </p>
        </Vazio>
      ) : (
        <>
          <ListaDePedidos titulo="À espera de ti" base="/ajuda" pedidos={porResponder} estado={chip} />
          <ListaDePedidos titulo="Em andamento" base="/ajuda" pedidos={aEspera} estado={chip} />
          <ListaDePedidos titulo="Terminados" base="/ajuda" pedidos={terminados} estado={chip} />
        </>
      )}
    </div>
  );
}
