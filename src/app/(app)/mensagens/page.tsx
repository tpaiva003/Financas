import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { isAdmin } from "@/lib/users";
import { getRepository } from "@/lib/data";
import type { ContactMessage } from "@/lib/data";
import type { TicketStatus } from "@/lib/domain";
import { nomesDasContas } from "@/lib/nome-das-contas";
import { quantos } from "@/lib/texto";
import { ESTADO_PARA_A_EQUIPA, separarPedidos } from "@/lib/pedidos-por-responder";
import { AtualizaSozinho } from "@/components/AtualizaSozinho";
import { CartaoDeMensagem } from "@/components/CartaoDeMensagem";
import { InviteUserForm } from "@/components/InviteUserForm";
import { ListaDePedidos } from "@/components/ListaDePedidos";
import { Cabecalho } from "@/components/ui/Cabecalho";
import { Folha } from "@/components/ui/Folha";
import { Segmentos } from "@/components/ui/Segmentos";
import { Vazio } from "@/components/ui/Vazio";

export const metadata = { title: "Mensagens · Rachar" };
export const dynamic = "force-dynamic";

type Vista = "responder" | "pedidos" | "lidas" | "arquivadas";

/**
 * Quem escreveu: os pedidos de ajuda de quem usa a app e os recados deixados na
 * página pública.
 *
 * Ficam no mesmo sítio porque são a mesma coisa do ponto de vista de quem
 * atende: alguém escreveu e está à espera. A página abre no que falta
 * responder; o resto são listas para consultar.
 */
export default async function MensagensPage({
  searchParams,
}: {
  searchParams: { arquivadas?: string; pedidos?: string; lidas?: string };
}) {
  const user = await requireUser();
  if (!isAdmin(user.id)) redirect("/dashboard");

  const vista: Vista =
    searchParams.arquivadas === "1"
      ? "arquivadas"
      : searchParams.pedidos === "1"
        ? "pedidos"
        : searchParams.lidas === "1"
          ? "lidas"
          : "responder";

  // Juntas: nenhuma depende das outras.
  const [todas, pedidos, nomes] = await Promise.all([
    getRepository().listContactMessages(),
    // Uma leitura falhada vira `null` e nunca lista vazia: "não há pedidos"
    // seria mentira.
    getRepository().listTicketsTodos().catch(() => null),
    nomesDasContas(),
  ]);
  const arquivadas = todas.filter((m) => m.archivedAt);
  const porLer = todas.filter((m) => !m.archivedAt && !m.readAt);
  const lidas = todas.filter((m) => !m.archivedAt && m.readAt);
  const { porResponder, aEspera, terminados } = separarPedidos(
    (pedidos ?? []).map((p) => ({ ...p, quem: nomes.get(p.createdBy) ?? p.createdBy })),
    "equipa",
  );
  const faltam = porLer.length + porResponder.length;

  const partes = [
    porResponder.length > 0 ? quantos(porResponder.length, "pedido de ajuda", "pedidos de ajuda") : null,
    porLer.length > 0 ? quantos(porLer.length, "mensagem", "mensagens") : null,
  ].filter(Boolean);

  const grupo = (titulo: string, lista: typeof porResponder) => (
    <ListaDePedidos titulo={titulo} base="/mensagens/pedidos" pedidos={lista} estado={chip} />
  );

  return (
    <div className="max-w-4xl space-y-6">
      {/* Chegam de outro lado enquanto esta página está aberta. */}
      <AtualizaSozinho segundos={45} />

      <Cabecalho
        titulo="Mensagens"
        frase={faltam > 0 ? `Por responder: ${partes.join(" e ")}.` : "Nada por responder."}
        acoes={
          <Folha botao="Convidar alguém" titulo="Convidar para a app">
            <InviteUserForm />
          </Folha>
        }
      />

      {pedidos === null ? (
        <p role="alert" className="card p-5 text-sm text-fg-muted">
          Não consegui ler os pedidos de ajuda. Pode faltar correr a migração 0032. Não quer dizer
          que não haja nenhum.
        </p>
      ) : null}

      <Segmentos
        rotulo="Que mensagens ver"
        atual={vista}
        opcoes={[
          { id: "responder", label: `Por responder (${faltam})`, href: "/mensagens" },
          {
            id: "pedidos",
            label: `Pedidos (${pedidos === null ? "?" : pedidos.length})`,
            href: "/mensagens?pedidos=1",
          },
          { id: "lidas", label: `Lidas (${lidas.length})`, href: "/mensagens?lidas=1" },
          { id: "arquivadas", label: `Arquivadas (${arquivadas.length})`, href: "/mensagens?arquivadas=1" },
        ]}
      />

      {vista === "responder" ? (
        faltam === 0 ? (
          pedidos === null ? null : (
            <Vazio icone="certo" titulo="Está tudo respondido">
              <p>Os pedidos de ajuda e as mensagens da página pública aparecem aqui quando chegarem.</p>
            </Vazio>
          )
        ) : (
          <>
            {grupo("Pedidos de ajuda", porResponder)}
            {porLer.length > 0 ? <Mensagens titulo="Mensagens da página pública" lista={porLer} /> : null}
          </>
        )
      ) : vista === "pedidos" ? (
        pedidos === null ? null : pedidos.length === 0 ? (
          <Vazio icone="ajuda" titulo="Ainda ninguém pediu ajuda" />
        ) : (
          <>
            {grupo("Por responder", porResponder)}
            {grupo("À espera da pessoa", aEspera)}
            {grupo("Terminados", terminados)}
          </>
        )
      ) : vista === "lidas" ? (
        lidas.length === 0 ? (
          <Vazio icone="mensagens" titulo="Nenhuma mensagem lida" />
        ) : (
          <Mensagens titulo="Mensagens lidas" lista={lidas} />
        )
      ) : arquivadas.length === 0 ? (
        <Vazio icone="mensagens" titulo="Nada no arquivo" />
      ) : (
        <Mensagens titulo="Arquivo" lista={arquivadas} />
      )}
    </div>
  );
}

function chip(s: TicketStatus) {
  return (
    <span className={`chip shrink-0 ${s === "novo" ? "border-warn/50 text-warn" : ""}`}>
      {ESTADO_PARA_A_EQUIPA[s]}
    </span>
  );
}

function Mensagens({ titulo, lista }: { titulo: string; lista: ContactMessage[] }) {
  return (
    <section>
      <h2 className="label">{titulo}</h2>
      <ul className="card divide-y divide-hair2">
        {lista.map((m) => (
          <CartaoDeMensagem key={m.id} m={m} />
        ))}
      </ul>
    </section>
  );
}
