"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { randomBytes, randomUUID } from "node:crypto";
import { requireUser } from "@/lib/session";
import { getRepository } from "@/lib/data";
import { TOKEN_VALIDITY_MS, hashToken } from "@/lib/tokens";
import { isAdmin, userByEmail } from "@/lib/users";
import { isEmailAllowed } from "@/lib/env";
import { sendInvite, emailConfigured } from "@/lib/email/send";
import type { ActionState } from "./_tipos";

/**
 * Convida alguém para experimentar a app com conta INDEPENDENTE: não fica
 * ligado a nenhum ambiente do anfitrião, por isso os dados dele não aparecem
 * aqui (e os daqui não aparecem lá). Ao entrar pela primeira vez, recebe um
 * ambiente "Pessoal" só dele e define a palavra-chave.
 */
export async function inviteUserAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  if (!isAdmin(user.id)) return { error: "Sem permissão." };

  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!name) return { error: "Indica o nome." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Email inválido." };
  if (isEmailAllowed(email) || userByEmail(email)) {
    return { error: "Esse email já pertence a um utilizador base." };
  }

  const repo = getRepository();
  if (await repo.getAppUserByEmail(email)) return { error: "Esse email já tem acesso." };

  const userId = `usr_${randomUUID()}`;
  await repo.createAppUser({ id: userId, email, name });

  // O ambiente é criado já com a pessoa lá dentro, e SÓ com ela. O dono da
  // plataforma nunca entra como participante no ambiente de um cliente: gere a
  // plataforma, não participa nas contas de quem a usa (ver domain/tenancy.ts).
  const spaceName = String(formData.get("spaceName") ?? "").trim() || "Pessoal";
  try {
    await repo.createSpace({
      name: spaceName.slice(0, 80),
      createdBy: userId,
      members: [{ name, linkedUserId: userId, email }],
    });
  } catch {
    // Se falhar, a pessoa entra na mesma: o primeiro acesso cria-lhe um.
  }

  /**
   * O convite leva a ligação que define a primeira palavra-chave.
   *
   * **É a mesma máquina da reposição, e de propósito.** Enquanto a entrada
   * definia a palavra-chave, a conta ficava ao alcance de quem soubesse o email
   * antes de a pessoa entrar — e a janela era exactamente a espera dela. Com a
   * ligação, quem a define é quem recebe o email daquele endereço.
   *
   * Sem email, a pessoa não sabe que foi convidada e não tem como entrar. Por
   * isso o resultado diz sempre se a mensagem saiu, e o que fazer se não saiu.
   */
  const token = randomBytes(32).toString("base64url");
  const convite = await repo
    .createPasswordResetToken({
      userId,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + TOKEN_VALIDITY_MS).toISOString(),
    })
    .then(() => true)
    .catch(() => false);
  const mail = convite
    ? await sendInvite(email, name, token)
    : { sent: false as const, reason: "não consegui preparar a ligação de acesso" };

  // Se esta pessoa estava na fila de espera, fica registado que o convite saiu
  // — é o que faz a fila mostrar quem ainda espera em vez de quem já entrou.
  // Melhor esforço: quem não estava na fila não é afetado.
  if (mail.sent) {
    await repo.markWaitlistInvited(email, new Date().toISOString()).catch(() => {});
  }

  revalidatePath("/mensagens");
  revalidatePath("/plataforma");
  return {
    ok: true,
    message: mail.sent
      ? `${name} recebeu um email com as instruções. Ambiente "${spaceName}" criado, só com ela.`
      : `Conta criada e ambiente "${spaceName}" pronto, mas o email NÃO foi enviado${
          emailConfigured() ? ` (${mail.reason})` : " (envio de email por configurar)"
        }. Manda-lhe tu o link de "Recuperar palavra-chave" em rachar.pt/recuperar, com ${email}.`,
  };
}

// ---- Remover contas da plataforma -----------------------------------------

/**
 * Retira o acesso de alguém à plataforma.
 *
 * NÃO apaga o histórico. Os participantes que estavam ligados a esta conta
 * ficam sem ligação, o que significa que as despesas continuam a contar para o
 * saldo de quem partilha o ambiente. Apagar as despesas de uma pessoa
 * desequilibrava contas alheias que já podem ter sido acertadas, e isso não é
 * reversível.
 *
 * Para apagar mesmo os dados (pedido de RGPD), há `deleteAccountDataAction`.
 */
export async function removeAccountAccessAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  if (!isAdmin(user.id)) return { error: "Sem permissão." };

  const userId = String(formData.get("userId") ?? "").trim();
  if (!userId) return { error: "Falta a conta." };
  // O dono da plataforma não se pode remover a si próprio por engano.
  if (userId === user.id) return { error: "Não te podes remover a ti próprio." };

  const repo = getRepository();
  try {
    await repo.unlinkUserFromMembers(userId);
    await repo.deleteAppUser(userId);
  } catch (e) {
    // Antes isto era engolido, e a página recarregava igual sem dizer nada.
    // Uma remoção que falha em silêncio é pior do que uma que recusa: quem
    // carrega fica a achar que correu bem.
    return { error: e instanceof Error ? e.message : "Não consegui remover a conta." };
  }

  revalidatePath("/plataforma");
  revalidatePath("/", "layout");
  return { ok: true, message: "Acesso retirado. O histórico ficou." };
}

/**
 * Apaga a conta E os ambientes onde a pessoa estava sozinha.
 *
 * Ambientes partilhados ficam de pé: as contas das outras pessoas não podem
 * desaparecer porque uma delas saiu.
 */
export async function deleteAccountDataAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  if (!isAdmin(user.id)) return { error: "Sem permissão." };
  if (String(formData.get("confirmar") ?? "").trim().toLowerCase() !== "apagar") {
    return { error: 'Escreve "apagar" para confirmar.' };
  }

  const userId = String(formData.get("userId") ?? "").trim();
  if (!userId) return { error: "Falta a conta." };
  if (userId === user.id) return { error: "Não te podes apagar a ti próprio." };

  try {
    await getRepository().deleteAccountAndSoleSpaces(userId);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Não consegui apagar a conta." };
  }

  revalidatePath("/plataforma");
  revalidatePath("/", "layout");
  return { ok: true, message: "Conta apagada." };
}

/** Dispensa os primeiros passos. Fica num cookie: é preferência de ecrã. */
export async function dismissOnboardingAction(): Promise<void> {
  cookies().set("rachar_onboarding", "off", {
    maxAge: 60 * 60 * 24 * 365,
    path: "/",
    sameSite: "lax",
  });
  revalidatePath("/dashboard");
}
