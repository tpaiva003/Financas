"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getSpaceContext } from "@/lib/space";
import { parseAmountCents } from "@/lib/form-helpers";
import { ESCRITA_CONGELADA } from "@/lib/congelamento";
import { getRepository } from "@/lib/data";
import { diaDoMes, hojeEmPortugal, nextOccurrence } from "@/lib/domain";
import { buildSplit, categoriaInvalida } from "./_partilhado";
import type { ActionState } from "./_tipos";

// ---- Despesas recorrentes (REQ-REC) ---------------------------------------

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const recurringSchema = z.object({
  description: z.string().trim().min(1, "Descrição obrigatória.").max(200),
  valueType: z.enum(["fixed", "variable"]).default("fixed"),
  frequency: z.enum(["weekly", "monthly", "yearly"]).default("monthly"),
  nextDate: z.string().regex(DATE_RE, "Data inválida."),
  endDate: z.string().optional(),
  categoryId: z.string().optional().nullable(),
  payerId: z.string().min(1),
  splitType: z.enum(["EQUAL", "PERCENT", "SOLE"]).default("EQUAL"),
  percentA: z.coerce.number().min(0).max(100).optional(),
  soleMemberId: z.string().optional(),
});


export async function createRecurringAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };
  const memberIds = ctx.fullMembers.map((m) => m.id);

  const parsed = recurringSchema.safeParse({
    description: formData.get("description"),
    valueType: formData.get("valueType") || "fixed",
    frequency: formData.get("frequency") || "monthly",
    nextDate: formData.get("nextDate"),
    endDate: formData.get("endDate") || undefined,
    categoryId: formData.get("categoryId") || null,
    payerId: formData.get("payerId"),
    splitType: formData.get("splitType") || "EQUAL",
    percentA: formData.get("percentA") ?? undefined,
    soleMemberId: formData.get("soleMemberId") ?? undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  const d = parsed.data;
  if (!memberIds.includes(d.payerId)) return { error: "Pagador inválido." };
  const semCategoria = await categoriaInvalida(ctx.space.id, d.categoryId);
  if (semCategoria) return { error: semCategoria };

  const amountCents = parseAmountCents(formData.get("amount"));
  if (Number.isNaN(amountCents)) return { error: "Valor inválido." };
  if (d.valueType === "fixed" && amountCents === null) {
    return { error: "Indica o valor (recorrente de valor fixo)." };
  }

  const endDate = d.endDate && DATE_RE.test(d.endDate) ? d.endDate : null;
  if (endDate && endDate < d.nextDate) return { error: "A data de fim é anterior à próxima data." };

  const built = buildSplit(
    { kind: "shared", splitType: d.splitType, percentA: d.percentA, soleMemberId: d.soleMemberId },
    memberIds,
    amountCents ?? 0,
  );
  if ("error" in built) return { error: built.error };

  await getRepository().createRecurring({
    spaceId: ctx.space.id,
    description: d.description,
    categoryId: d.categoryId ?? null,
    payerId: d.payerId,
    kind: "shared",
    split: built.split,
    amountCents,
    valueType: d.valueType,
    frequency: d.frequency,
    nextDate: d.nextDate,
    anchorDay: diaDoMes(d.nextDate),
    endDate,
    createdBy: ctx.user.id,
  });
  revalidatePath("/recorrentes");
  revalidatePath("/dashboard");
  return { ok: true };
}

/**
 * Edita um template recorrente. O campo `applyScope` decide o alcance:
 *  - "future": só afeta despesas futuras (o template).
 *  - "all": aplica também às despesas já geradas por este template. O valor
 *    nunca reescreve valores reais confirmados de recorrentes variáveis (só
 *    atualiza estimativas pendentes); num template fixo aplica-se a todas.
 */
export async function updateRecurringAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };
  const memberIds = ctx.fullMembers.map((m) => m.id);

  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "Recorrente inválida." };
  const repo = getRepository();
  const existing = await repo.getRecurring(id, ctx.space.id);
  if (!existing) return { error: "Recorrente não encontrada." };

  const parsed = recurringSchema.safeParse({
    description: formData.get("description"),
    valueType: formData.get("valueType") || "fixed",
    frequency: formData.get("frequency") || "monthly",
    nextDate: formData.get("nextDate"),
    endDate: formData.get("endDate") || undefined,
    categoryId: formData.get("categoryId") || null,
    payerId: formData.get("payerId"),
    splitType: formData.get("splitType") || "EQUAL",
    percentA: formData.get("percentA") ?? undefined,
    soleMemberId: formData.get("soleMemberId") ?? undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  const d = parsed.data;
  if (!memberIds.includes(d.payerId)) return { error: "Pagador inválido." };
  const semCategoria = await categoriaInvalida(ctx.space.id, d.categoryId);
  if (semCategoria) return { error: semCategoria };

  const amountCents = parseAmountCents(formData.get("amount"));
  if (Number.isNaN(amountCents)) return { error: "Valor inválido." };
  if (d.valueType === "fixed" && amountCents === null) {
    return { error: "Indica o valor (recorrente de valor fixo)." };
  }

  const endDate = d.endDate && DATE_RE.test(d.endDate) ? d.endDate : null;
  if (endDate && endDate < d.nextDate) return { error: "A data de fim é anterior à próxima data." };

  const built = buildSplit(
    { kind: "shared", splitType: d.splitType, percentA: d.percentA, soleMemberId: d.soleMemberId },
    memberIds,
    amountCents ?? 0,
  );
  if ("error" in built) return { error: built.error };

  await repo.updateRecurring(id, ctx.space.id, {
    description: d.description,
    categoryId: d.categoryId ?? null,
    payerId: d.payerId,
    split: built.split,
    amountCents,
    valueType: d.valueType,
    frequency: d.frequency,
    nextDate: d.nextDate,
    // Quem edita outra coisa em fevereiro vê "dia 28" no campo e não o pediu:
    // só uma data (ou frequência) mexida à mão muda o dia.
    ...(d.nextDate !== existing.nextDate || d.frequency !== existing.frequency
      ? { anchorDay: diaDoMes(d.nextDate) }
      : {}),
    endDate,
  });

  // Aplicar também às despesas já registadas por este template?
  const applyScope = String(formData.get("applyScope") ?? "future");
  if (applyScope === "all") {
    await repo.updateExpensesForRecurring(
      id,
      ctx.space.id,
      {
        description: d.description,
        categoryId: d.categoryId ?? null,
        payerId: d.payerId,
        split: built.split,
      },
      amountCents !== null
        ? { cents: amountCents, onlyPending: d.valueType === "variable" }
        : undefined,
    );
  }

  revalidatePath("/recorrentes");
  revalidatePath("/dashboard");
  revalidatePath("/despesas");
  revalidatePath("/saldo");
  return { ok: true };
}

/** Pausar, retomar, saltar uma ocorrência, terminar ou eliminar (REQ-REC-4). */
export async function recurringOpAction(formData: FormData): Promise<void> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return;
  if (ctx.congelado) return;
  const id = String(formData.get("id") ?? "");
  const op = String(formData.get("op") ?? "");
  if (!id) return;
  const repo = getRepository();

  if (op === "delete") {
    await repo.deleteRecurring(id, ctx.space.id);
  } else if (op === "pause") {
    await repo.updateRecurring(id, ctx.space.id, { status: "paused" });
  } else if (op === "resume") {
    await repo.updateRecurring(id, ctx.space.id, { status: "active" });
  } else if (op === "skip") {
    const tpl = await repo.getRecurring(id, ctx.space.id);
    if (tpl) {
      await repo.updateRecurring(id, ctx.space.id, {
        nextDate: nextOccurrence(tpl.nextDate, tpl.frequency, tpl.anchorDay),
      });
    }
  } else if (op === "end") {
    const today = hojeEmPortugal();
    await repo.updateRecurring(id, ctx.space.id, { endDate: today, status: "paused" });
  }
  revalidatePath("/recorrentes");
  revalidatePath("/dashboard");
}

/** Confirma o valor real de uma despesa recorrente variável pendente (REQ-REC-2). */
export async function confirmRecurringExpenseAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };
  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "Despesa inválida." };
  const amountCents = parseAmountCents(formData.get("amount"));
  if (amountCents === null || Number.isNaN(amountCents)) {
    return { error: "Indica o valor real." };
  }
  // Como na edição: uma despesa que esta pessoa não vê não se confirma.
  if (!(await getRepository().getExpense(id, ctx.space.id, ctx.viewerMemberId))) {
    return { error: "Despesa não encontrada." };
  }
  await getRepository().confirmExpense(id, ctx.space.id, amountCents);
  revalidatePath("/recorrentes");
  revalidatePath("/dashboard");
  revalidatePath("/despesas");
  revalidatePath("/saldo");
  return { ok: true };
}
