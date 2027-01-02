"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getSpaceContext } from "@/lib/space";
import { parseAmountCents } from "@/lib/form-helpers";
import { ESCRITA_CONGELADA } from "@/lib/congelamento";
import { getRepository } from "@/lib/data";
import { categoriaInvalida } from "./_partilhado";
import type { ActionState } from "./_tipos";

// ---- Categorias por ambiente ----------------------------------------------

const HEX = /^#[0-9a-fA-F]{6}$/;

const categorySchema = z.object({
  name: z.string().trim().min(1, "Dá um nome à categoria.").max(40),
  color: z.string().trim().regex(HEX, "Cor inválida.").optional().or(z.literal("")),
  icon: z.string().trim().max(4).optional().or(z.literal("")),
});

export async function createCategoryAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };
  const parsed = categorySchema.safeParse({
    name: formData.get("name"),
    color: formData.get("color") || "",
    icon: formData.get("icon") || "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos." };

  await getRepository().createCategory({
    spaceId: ctx.space.id,
    name: parsed.data.name,
    color: parsed.data.color || "#64748b",
    icon: parsed.data.icon || null,
  });
  revalidatePath("/ambiente");
  revalidatePath("/despesas");
  return {};
}

export async function updateCategoryAction(formData: FormData): Promise<void> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return;
  if (ctx.congelado) return;
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  const parsed = categorySchema.safeParse({
    name: formData.get("name"),
    color: formData.get("color") || "",
    icon: formData.get("icon") || "",
  });
  if (!parsed.success) return;
  await getRepository().updateCategory(id, ctx.space.id, {
    name: parsed.data.name,
    color: parsed.data.color || "#64748b",
    icon: parsed.data.icon || null,
  });
  revalidatePath("/ambiente");
  revalidatePath("/despesas");
}

export async function deleteCategoryAction(formData: FormData): Promise<void> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return;
  if (ctx.congelado) return;
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await getRepository().deleteCategory(id, ctx.space.id);
  revalidatePath("/ambiente");
  revalidatePath("/despesas");
}

// ---- Metas de despesa ------------------------------------------------------

/**
 * Define ou apaga a meta mensal de uma categoria (ou do ambiente inteiro,
 * quando não vem categoria). Valor vazio apaga a meta.
 */
export async function saveSpendingGoalAction(formData: FormData): Promise<void> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return;
  if (ctx.congelado) return;

  const raw = String(formData.get("amount") ?? "").trim();
  // "__total__" é a meta do ambiente: na base de dados fica com categoria nula.
  const categoryValue = String(formData.get("categoryId") ?? "").trim();
  const categoryId = categoryValue && categoryValue !== "__total__" ? categoryValue : null;

  const repo = getRepository();
  if (!raw) {
    await repo.deleteSpendingGoal(ctx.space.id, categoryId).catch(() => {});
    revalidatePath("/relatorios");
    return;
  }

  const cents = parseAmountCents(raw);
  if (cents === null || Number.isNaN(cents)) return;
  if (await categoriaInvalida(ctx.space.id, categoryId)) return;
  await repo
    .upsertSpendingGoal({
      spaceId: ctx.space.id,
      categoryId,
      amountCents: cents,
      createdBy: ctx.user.id,
    })
    .catch(() => {
      // Tabela por criar: os relatórios continuam a funcionar sem metas.
    });
  revalidatePath("/relatorios");
}
