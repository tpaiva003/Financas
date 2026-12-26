"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSpaceContext, getTargetSpace } from "@/lib/space";
import { normalizeAmount } from "@/lib/form-helpers";
import { ESCRITA_CONGELADA } from "@/lib/congelamento";
import { getRepository } from "@/lib/data";
import { getSpaceBalance } from "@/lib/services/balance-service";
import { toCents, type Split } from "@/lib/domain";
import { semEspaco } from "./_partilhado";
import type { ActionState } from "./_tipos";

const settlementSchema = z.object({
  fromUserId: z.string().min(1),
  toUserId: z.string().min(1),
  amount: z.preprocess(normalizeAmount, z.coerce.number().positive("Valor tem de ser positivo")),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida"),
  note: z.string().trim().max(200).optional().nullable(),
});

export async function createSettlementAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };

  const parsed = settlementSchema.safeParse({
    fromUserId: formData.get("fromUserId"),
    toUserId: formData.get("toUserId"),
    amount: formData.get("amount"),
    date: formData.get("date"),
    note: formData.get("note") || null,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  const data = parsed.data;
  if (data.fromUserId === data.toUserId) {
    return { error: "O pagador e o recetor têm de ser diferentes." };
  }
  // Como no pagador de uma despesa: um id vindo do formulário não é prova de
  // nada. Um acerto entre ids que não são participantes deste ambiente
  // distorcia o saldo — e o saldo tem de ser sempre explicável.
  // Só os plenos: quem submete não entra no saldo, e um acerto com essa pessoa
  // punha lá uma parcela que nenhuma despesa explica.
  const idsDeMembros = ctx.fullMembers.map((m) => m.id);
  if (!idsDeMembros.includes(data.fromUserId) || !idsDeMembros.includes(data.toUserId)) {
    return { error: "Participante inválido." };
  }

  await getRepository().createSettlement({
    spaceId: ctx.space.id,
    fromUserId: data.fromUserId,
    toUserId: data.toUserId,
    amountCents: toCents(data.amount),
    currency: "EUR",
    date: data.date,
    note: data.note ?? null,
    createdBy: ctx.user.id,
  });

  revalidatePath("/dashboard");
  revalidatePath("/acertos");
  redirect("/acertos");
}

// ---- Fecho de período (acerto) --------------------------------------------

function revalidatePeriod() {
  revalidatePath("/dashboard");
  revalidatePath("/acertos");
  revalidatePath("/despesas");
  revalidatePath("/saldo");
}

/** Regista o(s) pagamento(s) sugerido(s) e fecha o período (colapsa despesas). */
export async function settleAndPayAction(): Promise<void> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return;
  if (ctx.congelado) return;
  const { transfers } = await getSpaceBalance(ctx.space.id, ctx.fullMembers, ctx.viewerMemberId);
  const today = new Date().toISOString().slice(0, 10);

  for (const t of transfers) {
    if (t.amountCents <= 0) continue;
    await getRepository().createSettlement({
      spaceId: ctx.space.id,
      fromUserId: t.fromUserId,
      toUserId: t.toUserId,
      amountCents: t.amountCents,
      currency: "EUR",
      date: today,
      note: "Acerto do período",
      createdBy: ctx.user.id,
    });
  }
  await getRepository().settleOpenExpenses(ctx.space.id);
  revalidatePeriod();
  redirect("/acertos");
}

/** Transita o saldo para o período seguinte: fecha sem registar pagamento. */
export async function carryBalanceAction(): Promise<void> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return;
  if (ctx.congelado) return;
  await getRepository().settleOpenExpenses(ctx.space.id);
  revalidatePeriod();
  redirect("/acertos");
}

/** Reabre o último fecho: volta a mostrar as despesas liquidadas. */
export async function reopenPeriodAction(): Promise<void> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return;
  if (ctx.congelado) return;
  await getRepository().reopenExpenses(ctx.space.id);
  revalidatePeriod();
  redirect("/acertos");
}

/**
 * Acerta o ambiente atual transferindo o saldo para outro ambiente: zera o
 * saldo aqui (com um acerto interno) e recria a dívida no ambiente destino,
 * entre os mesmos participantes (identificados pelo utilizador associado).
 * Só para ambientes de 2 pessoas com participantes com conta em ambos.
 */
export async function transferBalanceToSpaceAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };
  const targetId = String(formData.get("targetSpaceId") ?? "");
  if (!targetId || targetId === ctx.space.id) return { error: "Escolhe o ambiente destino." };
  // O destino tem regras próprias, e escrever lá é escrever LÁ: o estado do
  // ambiente aberto no ecrã não prova nada sobre o outro. Como na importação
  // para outro ambiente, é o `getTargetSpace` que responde por ele.
  const target = await getTargetSpace(ctx, targetId);
  if (!target) return { error: "Ambiente destino inválido." };
  if (target.congelado) {
    return { error: `O ambiente "${target.space.name}" está congelado: entra lá e reativa-o primeiro.` };
  }
  if (target.viewerRole === "submitter") {
    return { error: `No ambiente "${target.space.name}" só podes submeter despesas para aprovação.` };
  }
  const cheioNoDestino = await semEspaco(targetId, target.space.plan, "expenses");
  if (cheioNoDestino) return { error: cheioNoDestino };
  if (ctx.fullMembers.length !== 2) {
    return { error: "A transferência entre ambientes só está disponível para ambientes de 2 pessoas." };
  }

  const repo = getRepository();
  const { transfers } = await getSpaceBalance(ctx.space.id, ctx.fullMembers, ctx.viewerMemberId);
  const t = transfers[0];
  if (!t || t.amountCents <= 0) return { error: "Não há saldo para transferir." };

  const debtorX = ctx.fullMembers.find((m) => m.id === t.fromUserId);
  const creditorX = ctx.fullMembers.find((m) => m.id === t.toUserId);
  if (!debtorX?.linkedUserId || !creditorX?.linkedUserId) {
    return { error: "Os participantes têm de ter conta associada para transferir entre ambientes." };
  }

  const targetSpace = target.space;
  // Plenos também lá: 100% de uma despesa em cima de quem só submete não é uma
  // dívida transferida, é uma despesa que ninguém deve.
  const targetMembers = target.fullMembers;
  const debtorY = targetMembers.find((m) => m.linkedUserId === debtorX.linkedUserId);
  const creditorY = targetMembers.find((m) => m.linkedUserId === creditorX.linkedUserId);
  if (!debtorY || !creditorY) {
    return { error: `O ambiente "${targetSpace.name}" não tem os mesmos participantes.` };
  }

  const today = new Date().toISOString().slice(0, 10);

  // Recria a dívida no destino: despesa paga por quem é credor, 100% do devedor.
  const split: Split = { type: "PERCENT", weights: { [debtorY.id]: 100, [creditorY.id]: 0 } };
  await repo.createExpense({
    spaceId: targetId,
    description: `Saldo transferido de ${ctx.space.name}`,
    amountCents: t.amountCents,
    currency: "EUR",
    transactionDate: today,
    categoryId: null,
    payerId: creditorY.id,
    kind: "shared",
    split,
    origin: "manual",
    status: "confirmed",
    ownerId: creditorY.id,
    visibleToPartner: false,
    createdBy: ctx.user.id,
  });

  // Zera o ambiente atual com um acerto interno e colapsa as despesas.
  await repo.createSettlement({
    spaceId: ctx.space.id,
    fromUserId: debtorX.id,
    toUserId: creditorX.id,
    amountCents: t.amountCents,
    currency: "EUR",
    date: today,
    note: `Saldo transferido para ${targetSpace.name}`,
    createdBy: ctx.user.id,
  });
  await repo.settleOpenExpenses(ctx.space.id);

  revalidatePeriod();
  revalidatePath("/", "layout");
  redirect("/acertos");
}
