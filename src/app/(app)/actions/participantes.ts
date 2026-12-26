"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { randomBytes } from "node:crypto";
import { getSpaceContext } from "@/lib/space";
import { ESCRITA_CONGELADA } from "@/lib/congelamento";
import { getRepository } from "@/lib/data";
import { INVITE_VALIDITY_MS, hashToken } from "@/lib/tokens";
import { userByEmail, householdUsers } from "@/lib/users";
import { isEmailAllowed } from "@/lib/env";
import { sendMemberInvite, emailConfigured, siteUrl } from "@/lib/email/send";
import { hojeEmPortugal, accountsVisibleTo, nomeadosNaDivisao } from "@/lib/domain";
import { semEspaco } from "./_partilhado";
import type { ActionState } from "./_tipos";

/** O lugar guarda despesas pessoais de quem lá esteve: só essa conta volta a entrar nele. */
const LUGAR_COM_PESSOAIS =
  "Este participante tem despesas pessoais de quem o usava, e só essa conta o pode voltar a ocupar. Acrescenta outro participante.";

// ---- Acesso de submissão (role submitter) ---------------------------------

/**
 * O acesso passou a ser um CONVITE, não uma conta feita por outra pessoa.
 *
 * Escrever aqui um email criava logo a conta — em nome de alguém que não pediu
 * nada, não consentiu nada e nem sabia. A conta só nasce quando quem recebe o
 * email abre a ligação e escolhe a palavra-chave; ignorar o email é recusar, e
 * não fica nada criado. Até lá o participante fica «convite enviado».
 */
async function criarConviteDeSubmissao(
  ctx: Awaited<ReturnType<typeof getSpaceContext>>,
  memberId: string,
  email: string,
): Promise<ActionState> {
  const repo = getRepository();
  const token = randomBytes(32).toString("base64url");
  try {
    await repo.createMemberInvite({
      spaceId: ctx.space.id,
      memberId,
      email,
      tokenHash: hashToken(token),
      invitedBy: ctx.user.id,
      expiresAt: new Date(Date.now() + INVITE_VALIDITY_MS).toISOString(),
    });
  } catch {
    return { error: "Não deu para preparar o convite. Tenta outra vez." };
  }

  const memberName = ctx.members.find((m) => m.id === memberId)?.name ?? "";
  const mail = await sendMemberInvite(email, memberName, ctx.space.name, token);
  if (mail.sent) {
    return { ok: true, message: `Convite enviado para ${email}. Vale sete dias.` };
  }
  // Sem envio de email (p.ex. em desenvolvimento), a ligação é a única forma de
  // o convite chegar: mostra-se a quem convidou, para a passar em mão. Quem a
  // abre e escolhe a palavra-chave continua a ser quem aceita.
  if (!emailConfigured()) {
    return {
      ok: true,
      message: `O envio de email não está configurado. Passa esta ligação a ${memberName}: ${siteUrl()}/convite/${token}`,
    };
  }
  return {
    error: `O convite ficou registado mas o email não saiu (${mail.reason ?? "falha no envio"}). Tenta "Dar acesso" outra vez para reenviar.`,
  };
}

export async function grantSubmitterAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };
  const memberId = String(formData.get("memberId") ?? "");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();

  const member = ctx.members.find((m) => m.id === memberId);
  if (!member) return { error: "Participante inválido." };
  if (member.linkedUserId) return { error: "Este participante já tem acesso." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Email inválido." };
  if (isEmailAllowed(email) || userByEmail(email)) {
    return { error: "Esse email já pertence a um utilizador base." };
  }
  if (await getRepository().getAppUserByEmail(email)) {
    return { error: "Esse email já tem acesso." };
  }

  if (await getRepository().hasHiddenPersonalExpenses(memberId, ctx.space.id, null)) {
    return { error: LUGAR_COM_PESSOAIS };
  }

  const resultado = await criarConviteDeSubmissao(ctx, memberId, email);
  revalidatePath("/ambiente");
  revalidatePath("/", "layout");
  return resultado;
}

/** Cancela um convite pendente: a ligação enviada deixa de servir. */
export async function cancelMemberInviteAction(formData: FormData): Promise<void> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return;
  if (ctx.congelado) return;
  const memberId = String(formData.get("memberId") ?? "");
  const member = ctx.members.find((m) => m.id === memberId);
  if (!member) return;
  await getRepository().deleteMemberInvites(memberId, ctx.space.id);
  revalidatePath("/ambiente");
}

export async function revokeSubmitterAction(formData: FormData): Promise<void> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return;
  if (ctx.congelado) return;
  const memberId = String(formData.get("memberId") ?? "");
  const member = ctx.members.find((m) => m.id === memberId);
  // Só revoga submitters (nunca utilizadores base).
  if (!member || member.role !== "submitter" || !member.linkedUserId) return;

  /**
   * A conta só se apaga quando não serve para mais nada.
   *
   * O convite cria-a para este ambiente, mas ela pode entretanto ter sido
   * associada a um participante de outro. Apagá-la aí tirava à pessoa o acesso
   * a contas que não são deste ambiente, e quem revoga não manda nelas.
   */
  const deOutros = (await getRepository().listSpacesForUser(member.linkedUserId)).some(
    (s) => s.id !== ctx.space.id,
  );
  if (!deOutros) await getRepository().deleteAppUser(member.linkedUserId);
  await getRepository().updateMember(memberId, ctx.space.id, {
    role: "full",
    linkedUserId: null,
  });
  // Um convite pendente que sobrasse era uma ligação viva para um acesso que
  // se acabou de tirar.
  await getRepository().deleteMemberInvites(memberId, ctx.space.id).catch(() => {});
  revalidatePath("/ambiente");
  revalidatePath("/", "layout");
}

/**
 * O `spaceId` NÃO vem daqui.
 *
 * Vinha do formulário, e as verificações de papel e de tecto eram feitas contra
 * o ambiente atual enquanto a escrita ia para o ambiente que viesse no pedido —
 * ou seja, dava para enfiar um participante (e um login) no ambiente de outra
 * pessoa. Passa a ser sempre o `ctx.space.id`, que já foi validado contra os
 * ambientes de quem está a pedir.
 */
const memberSchema = z.object({
  name: z.string().trim().min(1, "Indica um nome.").max(80),
  email: z.string().trim().email("Email inválido.").max(200).optional().or(z.literal("")),
});

export async function addMemberAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };
  const cheio = await semEspaco(ctx.space.id, ctx.space.plan, "members");
  if (cheio) return { error: cheio };

  const grantSubmit = formData.get("grantSubmit") === "on";
  const accessEmail = String(formData.get("accessEmail") ?? "").trim().toLowerCase();

  const parsed = memberSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email") || "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos." };

  const repo = getRepository();

  // Validação do acesso de submissão (quando pedido na mesma ação).
  if (grantSubmit) {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(accessEmail)) {
      return { error: "Indica um email válido para o acesso." };
    }
    if (isEmailAllowed(accessEmail) || userByEmail(accessEmail)) {
      return { error: "Esse email já pertence a um utilizador base." };
    }
    if (await repo.getAppUserByEmail(accessEmail)) {
      return { error: "Esse email já tem acesso." };
    }
  }

  /**
   * O que fazer ao histórico, decidido por quem acrescenta.
   *
   * `null` = divide tudo, incluindo o que já lá está. Uma data = só dessa data
   * em diante. Por omissão fica a data de hoje, que é a resposta que não mexe
   * em saldo nenhum já apresentado — a escolha segura quando alguém carrega no
   * botão sem ler.
   */
  const hoje = hojeEmPortugal();
  const participa = String(formData.get("participa") ?? "agora");
  let participatesFrom: string | null = hoje;
  if (participa === "tudo") {
    participatesFrom = null;
  } else if (participa === "desde") {
    const escolhida = String(formData.get("participaDesde") ?? "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(escolhida)) {
      return { error: "Indica a data a partir da qual esta pessoa divide despesas." };
    }
    participatesFrom = escolhida;
  }

  const member = await repo.addMember({
    spaceId: ctx.space.id,
    name: parsed.data.name,
    email: grantSubmit ? accessEmail : parsed.data.email || null,
    participatesFrom,
  });

  // O acesso segue por convite: a conta só nasce quando a pessoa aceitar. O
  // participante fica criado na mesma — dividir despesas não depende do aceite.
  if (grantSubmit) {
    const convite = await criarConviteDeSubmissao(
      { ...ctx, members: [...ctx.members, member] },
      member.id,
      accessEmail,
    );
    revalidatePath("/ambiente");
    revalidatePath("/", "layout");
    if (convite.error) {
      return { error: `${parsed.data.name} ficou como participante, mas o convite falhou: ${convite.error}` };
    }
    return convite;
  }

  revalidatePath("/ambiente");
  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Associa um participante a uma conta existente, sem lhe mudar o papel.
 * É isto que permite reconhecer a MESMA pessoa em ambientes diferentes (e, por
 * isso, transferir saldos entre ambientes).
 */
export async function linkMemberAccountAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };

  const memberId = String(formData.get("memberId") ?? "");
  const userId = String(formData.get("userId") ?? "");
  const member = ctx.members.find((m) => m.id === memberId);
  if (!member) return { error: "Participante inválido." };
  // Quem tem acesso próprio de submissão não troca de conta por aqui, nem para
  // nenhuma nem para outra: o Revogar trata a conta que lá estiver como a que o
  // convite criou.
  if (member.role === "submitter") {
    return { error: "Este participante tem acesso próprio: usa Revogar." };
  }

  if (!userId) return { error: "Escolhe uma conta." };
  // Trocar a conta de quem já tem uma é tirar-lhe o acesso com outro nome.
  if (member.linkedUserId) {
    return member.linkedUserId === userId
      ? { ok: true }
      : { error: `${member.name} já tem conta associada. Só essa pessoa a pode desligar.` };
  }

  const known = await listKnownAccounts();
  const account = known.find((a) => a.id === userId);
  if (!account) return { error: "Conta desconhecida." };
  // Duas pessoas diferentes não podem partilhar a mesma conta no ambiente.
  const taken = ctx.members.find((m) => m.id !== memberId && m.linkedUserId === userId);
  if (taken) return { error: `Essa conta já está associada a ${taken.name}.` };
  if (await getRepository().hasHiddenPersonalExpenses(memberId, ctx.space.id, userId)) {
    return { error: LUGAR_COM_PESSOAIS };
  }

  await getRepository().updateMember(memberId, ctx.space.id, {
    linkedUserId: userId,
    email: account.email,
  });

  revalidatePath("/ambiente");
  revalidatePath("/acertos");
  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Sair do ambiente: a própria pessoa desliga a sua conta.
 *
 * As despesas ficam, porque o saldo dos outros depende delas. Se mais ninguém
 * puder entrar, recusa-se: o ambiente ficava sem dono e ninguém lá voltava.
 */
export async function leaveSpaceAction(
  _prev: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };
  const eu = ctx.members.find((m) => m.linkedUserId === ctx.user.id);
  if (!eu) return { error: "Participante inválido." };
  if (!ctx.fullMembers.some((m) => m.id !== eu.id && m.linkedUserId)) {
    return { error: "És a única pessoa com acesso a este ambiente: se saíres, ninguém volta a entrar." };
  }
  await getRepository().updateMember(eu.id, ctx.space.id, { linkedUserId: null });
  await getRepository().deleteMemberInvites(eu.id, ctx.space.id).catch(() => {});
  revalidatePath("/", "layout");
  redirect("/dashboard");
}

/**
 * Retirar o acesso a OUTRA pessoa.
 *
 * Separado de associar contas de propósito: é uma decisão com nome e com
 * confirmação, não uma opção vazia numa lista. O que era pessoal continua
 * escondido, porque o lugar só volta a abrir com a conta de quem saiu.
 */
export async function removeMemberAccessAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };
  const member = ctx.members.find((m) => m.id === String(formData.get("memberId") ?? ""));
  if (!member?.linkedUserId) return { error: "Participante inválido." };
  if (member.linkedUserId === ctx.user.id) return { error: "Para saíres tu, usa Sair do ambiente." };
  if (member.role === "submitter") {
    return { error: "Este participante tem acesso próprio: usa Revogar." };
  }
  await getRepository().updateMember(member.id, ctx.space.id, { linkedUserId: null });
  await getRepository().deleteMemberInvites(member.id, ctx.space.id).catch(() => {});
  revalidatePath("/ambiente");
  revalidatePath("/", "layout");
  return { ok: true, message: `${member.name} deixou de ter acesso. As despesas ficaram.` };
}

/**
 * Contas que o utilizador atual pode ver: só as que partilham com ele pelo
 * menos um ambiente (ver `domain/tenancy.ts`).
 *
 * Isto era, antes, a lista de TODAS as contas da plataforma, o que mostrava o
 * nome e o email de gente de outro inquilino a quem abrisse o ecrã de
 * participantes. Numa app multi-inquilino ninguém pode sequer descobrir que as
 * outras contas existem.
 */
export async function listKnownAccounts(): Promise<{ id: string; name: string; email: string }[]> {
  const ctx = await getSpaceContext();
  const repo = getRepository();

  const memberships = await repo
    .listMembershipsInSpaces(ctx.spaces.map((s) => s.id))
    .catch(() => []);
  const allowed = new Set(accountsVisibleTo(ctx.user.id, memberships));

  const base = householdUsers().map((u) => ({ id: u.id, name: u.name, email: u.email }));
  const extra = await repo.listAppUsers().catch(() => []);
  const seen = new Set(base.map((b) => b.id));

  return [...base, ...extra.filter((a) => !seen.has(a.id))].filter((a) => allowed.has(a.id));
}

const memberEditSchema = z.object({
  name: z.string().trim().min(1, "Indica um nome.").max(80),
  email: z.string().trim().email("Email inválido.").max(200).optional().or(z.literal("")),
});

export async function updateMemberAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };
  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "Participante inválido." };
  const parsed = memberEditSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email") || "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos." };

  await getRepository().updateMember(id, ctx.space.id, {
    name: parsed.data.name,
    email: parsed.data.email || null,
  });
  revalidatePath("/ambiente");
  revalidatePath("/", "layout");
  revalidatePath("/dashboard");
  revalidatePath("/despesas");
  return { ok: true };
}

export async function deleteMemberAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };
  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "Participante inválido." };

  const member = ctx.members.find((m) => m.id === id);
  if (!member) return { error: "Participante não encontrado." };
  if (ctx.members.length <= 1) return { error: "Tem de existir pelo menos um participante." };
  if (member.linkedUserId) {
    return { error: "Este participante tem acesso à app e não pode ser eliminado." };
  }

  // Pagar não é a única forma de estar numa despesa: quem tem uma percentagem
  // escrita numa que outra pessoa pagou também deve dinheiro, e eliminá-lo
  // deixava essa dívida sem nome.
  const [activity, partilhadas] = await Promise.all([
    getRepository().countMemberActivity(id, ctx.space.id),
    getRepository().listExpenses({
      spaceId: ctx.space.id,
      viewerId: ctx.viewerMemberId,
      kind: "shared",
    }),
  ]);
  if (activity > 0 || partilhadas.some((e) => nomeadosNaDivisao(e.split).includes(id))) {
    return {
      error: "Tem despesas ou acertos associados. Reatribui-os antes de eliminar.",
    };
  }

  await getRepository().deleteMember(id, ctx.space.id);
  // Sem o participante, um convite pendente dele apontava para o vazio.
  await getRepository().deleteMemberInvites(id, ctx.space.id).catch(() => {});
  revalidatePath("/ambiente");
  revalidatePath("/", "layout");
  return { ok: true };
}
