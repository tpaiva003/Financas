import Link from "next/link";
import { PaginaSimples } from "@/components/PaginaSimples";
import { AcceptInviteForm } from "@/components/AcceptInviteForm";
import { getRepository } from "@/lib/data";
import { hashToken } from "@/lib/tokens";

// `noindex`: cada URL destas carrega um token de uso único.
export const metadata = {
  title: "Convite · Rachar",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

/**
 * A página onde um convite se aceita — pública, porque quem chega aqui ainda
 * não tem conta nenhuma (a conta nasce no aceite).
 *
 * Mostra-se ONDE se vai entrar e COM que email antes de pedir seja o que for:
 * aceitar às cegas não é consentir. E um convite morto diz-se já, em vez de
 * deixar a pessoa escolher uma palavra-chave para um formulário que ia falhar.
 */
export default async function ConvitePage({ params }: { params: { token: string } }) {
  const repo = getRepository();
  const convite = await repo.peekMemberInvite(hashToken(params.token)).catch(() => null);

  if (!convite) {
    return (
      <PaginaSimples
        titulo="Este convite já não serve"
        frase="A ligação já foi usada, foi cancelada ou expirou. Os convites valem sete dias e servem uma vez só."
      >
        <p className="text-[0.9375rem] leading-relaxed text-fg-muted">
          Se ainda não aceitaste, pede um convite novo a quem te convidou. Se já
          aceitaste, a tua conta está criada e só falta entrar.
        </p>
        <Link href="/login" className="btn-primary mt-6 w-full sm:w-auto">Entrar</Link>
      </PaginaSimples>
    );
  }

  const [space, members] = await Promise.all([
    repo.getSpace(convite.spaceId).catch(() => null),
    repo.listMembers(convite.spaceId).catch(() => []),
  ]);
  const memberName = members.find((m) => m.id === convite.memberId)?.name ?? "";

  return (
    <PaginaSimples
      titulo="Tens um convite"
      frase="Para submeter despesas neste ambiente. Escolhe uma palavra-chave e a tua conta fica criada."
    >
      <dl className="mb-6 space-y-3 border-y border-hair2 py-4 text-sm">
        <Linha nome="Ambiente" valor={space?.name ?? "Sem nome"} />
        <Linha nome="Entras com" valor={convite.email} />
        {memberName ? <Linha nome="Apareces como" valor={memberName} /> : null}
      </dl>
      <AcceptInviteForm token={params.token} />
      <p className="mt-5 text-sm leading-relaxed text-fg-muted">
        As despesas que submeteres só contam depois de alguém com acesso completo
        ao ambiente as aprovar.
      </p>
      <p className="mt-2 text-sm leading-relaxed text-fg-muted">
        Não estavas à espera disto? Fecha a página: sem palavra-chave não se cria
        conta nenhuma.
      </p>
    </PaginaSimples>
  );
}

function Linha({ nome, valor }: { nome: string; valor: string }) {
  return (
    <div className="flex flex-wrap justify-between gap-x-4">
      <dt className="text-fg-muted">{nome}</dt>
      <dd className="min-w-0 break-words font-medium text-fg">{valor}</dd>
    </div>
  );
}
