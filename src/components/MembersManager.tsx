"use client";

import { useEffect, useState } from "react";
import { useFormState } from "react-dom";
import {
  updateMemberAction,
  deleteMemberAction,
  grantSubmitterAction,
  revokeSubmitterAction,
  cancelMemberInviteAction,
  leaveSpaceAction,
  linkMemberAccountAction,
  removeMemberAccessAction,
} from "@/app/(app)/actions/participantes";
import type { ActionState } from "@/app/(app)/actions/_tipos";
import {
  acoesDaPessoa,
  situacaoDaPessoa,
  PAPEL_EM_PALAVRAS,
  type AcaoDaPessoa,
} from "@/lib/pessoas-do-ambiente";
import { BotaoDeEnvio } from "./BotaoDeEnvio";
import { Modal } from "./Modal";
import { OpcaoDoMenu } from "./OpcaoDoMenu";
import { Avatar } from "./ui/Avatar";
import { MenuDeLinha } from "./ui/MenuDeLinha";

interface MemberOpt {
  id: string;
  name: string;
  email?: string | null;
  linkedUserId?: string | null;
  role?: "full" | "submitter";
}

export interface AccountOpt {
  id: string;
  name: string;
  email: string;
}

const empty: ActionState = {};

const NOME_DA_ACAO: Record<AcaoDaPessoa, string> = {
  editar: "Editar nome e email",
  "dar-acesso": "Dar acesso",
  associar: "Associar a uma conta",
  "cancelar-convite": "Cancelar convite",
  revogar: "Retirar acesso",
  "retirar-acesso": "Retirar acesso",
  sair: "Sair do ambiente",
  eliminar: "Eliminar",
};

const PERIGO: readonly AcaoDaPessoa[] = ["revogar", "retirar-acesso", "sair", "eliminar"];

export function MembersManager({
  members,
  accounts = [],
  pendingInvites = {},
  currentUserId,
}: {
  members: MemberOpt[];
  accounts?: AccountOpt[];
  /** Participante → email do convite pendente (ainda por aceitar). */
  pendingInvites?: Record<string, string>;
  /** Quem está a ver: só a própria pessoa desliga a sua conta. */
  currentUserId: string;
}) {
  return (
    // O cartão sobe enquanto um menu está aberto, senão o da última pessoa
    // abria por baixo do cartão seguinte.
    <ul className="card relative divide-y divide-hair2 px-4 py-1 has-[[aria-expanded=true]]:z-20 sm:px-5">
      {members.map((m) => (
        <Pessoa
          key={m.id}
          member={m}
          accounts={accounts}
          quantasPessoas={members.length}
          emailDoConvite={m.linkedUserId ? null : (pendingInvites[m.id] ?? null)}
          souEu={m.linkedUserId === currentUserId}
        />
      ))}
    </ul>
  );
}

function Pessoa({
  member,
  accounts,
  quantasPessoas,
  emailDoConvite,
  souEu,
}: {
  member: MemberOpt;
  accounts: AccountOpt[];
  quantasPessoas: number;
  emailDoConvite: string | null;
  souEu: boolean;
}) {
  // Os diálogos vivem aqui e não no menu, que se desmonta ao escolher.
  const [aberta, setAberta] = useState<AcaoDaPessoa | null>(null);
  const fechar = () => setAberta(null);

  const situacao = situacaoDaPessoa(member, emailDoConvite);
  const acoes = acoesDaPessoa(member, {
    emailDoConvite,
    souEu,
    quantasPessoas,
    haContasParaAssociar: accounts.length > 0,
  });

  return (
    <li className="flex items-center gap-3 py-3">
      <Avatar id={member.id} nome={member.name} className="h-10 w-10 text-[0.9375rem]" />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.9375rem] font-medium text-fg">
          <span className="min-w-0 break-words">{member.name}</span>
          {souEu ? <span className="text-[0.8125rem] font-normal text-fg-muted">tu</span> : null}
          {situacao === "convidada" ? (
            <span className="chip border-warn/50 font-normal text-warn">Convite por aceitar</span>
          ) : null}
        </p>
        <p className="text-[0.8125rem] text-fg-muted">{PAPEL_EM_PALAVRAS[situacao]}</p>
        {emailDoConvite || member.email ? (
          <p className="break-words text-[0.8125rem] text-fg-faint">{emailDoConvite ?? member.email}</p>
        ) : null}
      </div>

      <MenuDeLinha rotulo={`Ações de ${member.name}`}>
        {acoes.map((a) => (
          <OpcaoDoMenu key={a} perigo={PERIGO.includes(a)} aoEscolher={() => setAberta(a)}>
            {a === "dar-acesso" && emailDoConvite ? "Repetir convite" : NOME_DA_ACAO[a]}
          </OpcaoDoMenu>
        ))}
      </MenuDeLinha>

      {aberta === "editar" ? <Editar member={member} fechar={fechar} /> : null}
      {aberta === "dar-acesso" ? (
        <DarAcesso member={member} emailDoConvite={emailDoConvite} fechar={fechar} />
      ) : null}
      {aberta === "associar" ? <Associar member={member} accounts={accounts} fechar={fechar} /> : null}
      {aberta === "cancelar-convite" ? (
        <Confirmar
          titulo={`Cancelar o convite de ${member.name}?`}
          campo="memberId"
          id={member.id}
          acao={cancelarConvite}
          confirmar="Cancelar convite"
          recuar="Manter"
          fechar={fechar}
        >
          <p>
            A ligação enviada para {emailDoConvite} deixa de servir. {member.name} continua nas
            contas, e podes convidar outra vez quando quiseres.
          </p>
        </Confirmar>
      ) : null}
      {aberta === "revogar" ? (
        <Confirmar
          titulo={`Retirar o acesso a ${member.name}?`}
          campo="memberId"
          id={member.id}
          acao={revogarAcesso}
          confirmar="Retirar acesso"
          fechar={fechar}
        >
          <p>{member.name} deixa de poder entrar neste ambiente e de enviar despesas.</p>
          <p>As despesas que já enviou ficam. Se só usava a app aqui, a conta é apagada.</p>
        </Confirmar>
      ) : null}
      {/* Sair, ou tirar o acesso a outra pessoa. São duas ações diferentes, e
          ambas dizem o que acontece às despesas antes de se confirmar. */}
      {aberta === "sair" ? (
        <Confirmar
          titulo="Sair deste ambiente?"
          campo="memberId"
          id={member.id}
          acao={leaveSpaceAction}
          confirmar="Sair"
          fechar={fechar}
        >
          <p>As despesas partilhadas e os acertos ficam como estão, para o saldo não mudar.</p>
          <p>
            As tuas despesas pessoais continuam escondidas dos outros. Só dá para voltar se
            partilhares outro ambiente com alguém daqui, que associa outra vez a tua conta.
          </p>
        </Confirmar>
      ) : null}
      {aberta === "retirar-acesso" ? (
        <Confirmar
          titulo={`Retirar o acesso a ${member.name}?`}
          campo="memberId"
          id={member.id}
          acao={removeMemberAccessAction}
          confirmar="Retirar acesso"
          fechar={fechar}
        >
          <p>As despesas partilhadas e os acertos ficam como estão, para o saldo não mudar.</p>
          <p>
            As despesas pessoais de {member.name} continuam escondidas. Se as houver, só essa conta
            pode voltar a este lugar, e apenas enquanto partilharem outro ambiente.
          </p>
        </Confirmar>
      ) : null}
      {aberta === "eliminar" ? (
        <Confirmar
          titulo={`Eliminar ${member.name}?`}
          campo="id"
          id={member.id}
          acao={deleteMemberAction}
          confirmar="Eliminar"
          fechar={fechar}
        >
          <p>
            Só dá para eliminar quem não tem despesas nem acertos. Se os houver, nada é apagado e
            dizemos-te aqui.
          </p>
        </Confirmar>
      ) : null}
    </li>
  );
}

type AcaoComEstado = (estado: ActionState, dados: FormData) => Promise<ActionState>;

/** As ações que não respondem nada contam como feitas quando acabam. */
function semResposta(acao: (dados: FormData) => Promise<void>): AcaoComEstado {
  return async (_estado, dados) => {
    await acao(dados);
    return { ok: true };
  };
}

const cancelarConvite = semResposta(cancelMemberInviteAction);
const revogarAcesso = semResposta(revokeSubmitterAction);

function Confirmar({
  titulo,
  campo,
  id,
  acao,
  confirmar,
  recuar = "Cancelar",
  fechar,
  children,
}: {
  titulo: string;
  /** O nome do campo que cada ação espera. */
  campo: "id" | "memberId";
  id: string;
  acao: AcaoComEstado;
  confirmar: string;
  recuar?: string;
  fechar: () => void;
  children: React.ReactNode;
}) {
  const [estado, enviar] = useFormState(acao, empty);
  useFecharAoGravar(estado, fechar);
  return (
    <Modal titulo={titulo} aoFechar={fechar}>
      <div className="mt-2 space-y-2 text-sm text-fg-muted">{children}</div>
      {estado.error ? (
        <p role="alert" className="mt-3 text-sm text-debt">{estado.error}</p>
      ) : null}
      <form action={enviar} className="mt-5 flex flex-wrap justify-end gap-2">
        <input type="hidden" hidden name={campo} value={id} />
        <button type="button" onClick={fechar} className="btn-ghost">{recuar}</button>
        <BotaoDeEnvio className="btn-secondary text-debt">{confirmar}</BotaoDeEnvio>
      </form>
    </Modal>
  );
}

function Editar({ member, fechar }: { member: MemberOpt; fechar: () => void }) {
  const [estado, enviar] = useFormState(updateMemberAction, empty);
  useFecharAoGravar(estado, fechar);
  return (
    <Modal lateral titulo={`Editar ${member.name}`} aoFechar={fechar}>
      <form action={enviar} className="space-y-4">
        <input type="hidden" hidden name="id" value={member.id} />
        <div>
          <label className="label" htmlFor={`nome-${member.id}`}>Nome</label>
          <input
            id={`nome-${member.id}`}
            name="name"
            required
            maxLength={80}
            defaultValue={member.name}
            className="input"
          />
        </div>
        <div>
          <label className="label" htmlFor={`email-${member.id}`}>Email (opcional)</label>
          <input
            id={`email-${member.id}`}
            name="email"
            type="email"
            defaultValue={member.email ?? ""}
            className="input"
          />
          {member.linkedUserId ? (
            <p className="mt-1.5 text-[0.8125rem] text-fg-muted">
              É só um contacto. Não muda o email com que esta pessoa entra.
            </p>
          ) : null}
        </div>
        {estado.error ? <p role="alert" className="text-sm text-debt">{estado.error}</p> : null}
        <BotaoDeEnvio aEnviar="A guardar…">Guardar</BotaoDeEnvio>
      </form>
    </Modal>
  );
}

function DarAcesso({
  member,
  emailDoConvite,
  fechar,
}: {
  member: MemberOpt;
  emailDoConvite: string | null;
  fechar: () => void;
}) {
  const [estado, enviar] = useFormState(grantSubmitterAction, empty);
  // A resposta fica à vista até se fechar: é aqui que vem a ligação para passar
  // em mão quando o email não sai.
  return (
    <Modal lateral titulo={`Dar acesso a ${member.name}`} aoFechar={fechar}>
      {estado.ok ? (
        <div className="space-y-4">
          <p role="status" className="painel break-words text-sm text-fg">
            {estado.message ?? "Convite enviado."}
          </p>
          <button type="button" onClick={fechar} className="btn-primary">Concluir</button>
        </div>
      ) : (
        <form action={enviar} className="space-y-4">
          <input type="hidden" hidden name="memberId" value={member.id} />
          <p className="text-sm text-fg-muted">
            {member.name} recebe um convite por email. Pode enviar despesas, que só contam depois
            de aprovadas.
          </p>
          <div>
            <label className="label" htmlFor={`convite-${member.id}`}>Email para o convite</label>
            <input
              id={`convite-${member.id}`}
              name="email"
              type="email"
              required
              defaultValue={emailDoConvite ?? member.email ?? ""}
              placeholder="email@exemplo.pt"
              className="input"
            />
          </div>
          {estado.error ? <p role="alert" className="text-sm text-debt">{estado.error}</p> : null}
          <BotaoDeEnvio aEnviar="A enviar…">Enviar convite</BotaoDeEnvio>
        </form>
      )}
    </Modal>
  );
}

/**
 * Conta associada: é o que identifica a MESMA pessoa em vários ambientes. Sem
 * isto não é possível transferir saldos entre ambientes.
 */
function Associar({
  member,
  accounts,
  fechar,
}: {
  member: MemberOpt;
  accounts: AccountOpt[];
  fechar: () => void;
}) {
  const [estado, enviar] = useFormState(linkMemberAccountAction, empty);
  useFecharAoGravar(estado, fechar);
  return (
    <Modal lateral titulo={`Associar ${member.name} a uma conta`} aoFechar={fechar}>
      <form action={enviar} className="space-y-4">
        <input type="hidden" hidden name="memberId" value={member.id} />
        <p className="text-sm text-fg-muted">
          Para quando {member.name} já usa a app contigo noutro ambiente. Passa a ver e a registar
          tudo neste, e os saldos podem passar de um ambiente para o outro.
        </p>
        <div>
          <label className="label" htmlFor={`conta-${member.id}`}>Conta</label>
          <select id={`conta-${member.id}`} name="userId" required defaultValue="" className="select">
            <option value="" disabled>Escolhe a conta</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>{a.name} ({a.email})</option>
            ))}
          </select>
        </div>
        {estado.error ? <p role="alert" className="text-sm text-debt">{estado.error}</p> : null}
        <BotaoDeEnvio aEnviar="A associar…">Associar</BotaoDeEnvio>
      </form>
    </Modal>
  );
}

function useFecharAoGravar(estado: ActionState, fechar: () => void) {
  useEffect(() => {
    if (estado.ok) fechar();
    // `fechar` é refeito a cada desenho e não muda o que faz.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado]);
}
