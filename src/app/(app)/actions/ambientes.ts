"use server";

import { z } from "zod";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { getSpaceContext, SPACE_COOKIE } from "@/lib/space";
import { ESCRITA_CONGELADA } from "@/lib/congelamento";
import { getRepository } from "@/lib/data";
import { checkLimit } from "@/lib/domain";
import type { ActionState } from "./_tipos";

// ---- Ambientes (spaces) ---------------------------------------------------

export async function setCurrentSpaceAction(formData: FormData): Promise<void> {
  await requireUser();
  const spaceId = String(formData.get("spaceId") ?? "");
  if (spaceId) {
    cookies().set(SPACE_COOKIE, spaceId, { path: "/", maxAge: 60 * 60 * 24 * 365 });
  }
  revalidatePath("/", "layout");
  redirect("/dashboard");
}

const spaceSchema = z.object({
  name: z.string().trim().min(1, "Dá um nome ao ambiente.").max(60),
  members: z.string().trim().max(400).optional(),
});

export async function createSpaceAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  // O tecto dos ambientes conta-se na pessoa, não dentro de um deles: é ela que
  // os cria. Basta um ser `full` para não haver tecto — quem foi convidado para
  // um ambiente sem limites não fica preso ao seu.
  const semTecto = ctx.spaces.some((s) => (s.plan ?? "free") === "full");
  const limiteAmbientes = checkLimit("spaces", ctx.spaces.length, semTecto ? "full" : "free");
  if (!limiteAmbientes.allowed) return { error: limiteAmbientes.message ?? "Limite atingido." };
  const user = ctx.user;
  const parsed = spaceSchema.safeParse({
    name: formData.get("name"),
    members: formData.get("members") || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos." };

  // Participantes extra (um por linha ou separados por vírgula), além do criador.
  const extras = (parsed.data.members ?? "")
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 20)
    .map((name) => ({ name }));

  const space = await getRepository().createSpace({
    name: parsed.data.name,
    createdBy: user.id,
    members: [{ name: user.name, linkedUserId: user.id, email: user.email }, ...extras],
  });

  cookies().set(SPACE_COOKIE, space.id, { path: "/", maxAge: 60 * 60 * 24 * 365 });
  revalidatePath("/", "layout");
  redirect("/dashboard");
}

/** Muda o nome do ambiente atual. */
export async function renameSpaceAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "Indica um nome." };
  if (name.length > 80) return { error: "Nome demasiado longo." };

  await getRepository().renameSpace(ctx.space.id, name);
  revalidatePath("/", "layout");
  revalidatePath("/ambiente");
  return { ok: true };
}

/**
 * Descongela um ambiente que ficou parado tempo de mais.
 *
 * **Isto não pede nada a ninguém.** Não há aprovação, não há espera e não há
 * contacto com o suporte: quem chega ao ambiente carrega no botão e volta a
 * escrever. O congelamento existe para não guardar indefinidamente dados de
 * quem nunca mais voltou — no momento em que alguém volta, deixou de ser esse
 * o caso, e insistir seria castigar em vez de arrumar.
 *
 * A guarda de escrita não se aplica aqui, de propósito: uma verificação de
 * congelamento nesta action trancava a porta pelo lado de dentro. O teste em
 * `lib/congelamento-actions.test.ts` conhece a excepção pelo nome.
 */
export async function reativarAmbienteAction(): Promise<void> {
  const ctx = await getSpaceContext();
  // Quem só submete não decide o estado do ambiente, tal como não lhe muda o
  // nome. Continua a poder ler tudo o que já lia.
  if (ctx.viewerRole === "submitter") return;

  await getRepository().setSpaceFrozen(ctx.space.id, null);
  // A atividade de hoje fica marcada na mesma: sem isto, o cron da noite
  // seguinte olhava para uma data velha e voltava a congelar o que se acabou
  // de descongelar.
  await getRepository()
    .touchSpaceActivity(ctx.space.id, new Date().toISOString())
    .catch(() => {});
  revalidatePath("/", "layout");
}

/** Sobe ou desce um ambiente na lista, guardando a nova ordem. */
export async function moveSpaceAction(formData: FormData): Promise<void> {
  const ctx = await getSpaceContext();
  const spaceId = String(formData.get("spaceId") ?? "");
  const dir = String(formData.get("dir") ?? "");
  const ids = ctx.spaces.map((s) => s.id);
  const from = ids.indexOf(spaceId);
  if (from < 0) return;

  const to = dir === "up" ? from - 1 : from + 1;
  if (to < 0 || to >= ids.length) return;
  [ids[from], ids[to]] = [ids[to]!, ids[from]!];

  try {
    await getRepository().reorderSpaces(ids);
  } catch {
    // A coluna de ordem pode não existir (migração 0010 por aplicar).
  }
  revalidatePath("/", "layout");
  revalidatePath("/ambiente");
}
