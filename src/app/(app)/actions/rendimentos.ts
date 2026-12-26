"use server";

import { revalidatePath } from "next/cache";
import { getSpaceContext } from "@/lib/space";
import { parseAmountCents } from "@/lib/form-helpers";
import { ESCRITA_CONGELADA } from "@/lib/congelamento";
import { getRepository } from "@/lib/data";
import type { ActionState } from "./_tipos";

// ---- Rendimento -----------------------------------------------------------

const INCOME_KINDS = ["salario", "extra", "juros", "dividendos", "renda", "outro"] as const;

export async function saveIncomeAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };

  const description = String(formData.get("description") ?? "").trim();
  if (!description) return { error: "Descreve o rendimento." };

  const cents = parseAmountCents(formData.get("amount"));
  if (cents === null || Number.isNaN(cents)) return { error: "Indica o valor recebido." };

  const date = String(formData.get("date") ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Data inválida." };

  const rawKind = String(formData.get("kind") ?? "salario");
  const kind = (INCOME_KINDS as readonly string[]).includes(rawKind)
    ? (rawKind as (typeof INCOME_KINDS)[number])
    : "outro";

  /**
   * Com id, corrige-se o que já lá está; sem id, regista-se de novo.
   *
   * O id vem do formulário mas **nunca decide o ambiente**: o `ctx.space.id` é
   * que manda, e o repositório exige-o. Um id de outro ambiente não encontra
   * linha nenhuma e não escreve nada.
   */
  const id = String(formData.get("id") ?? "").trim();
  if (id) {
    try {
      await getRepository().updateIncome(id, ctx.space.id, {
        kind,
        description: description.slice(0, 120),
        amountCents: cents,
        date,
        recurring: String(formData.get("recurring") ?? "") === "on",
        notes: String(formData.get("notes") ?? "").trim().slice(0, 300) || null,
      });
    } catch {
      return { error: "Não consegui gravar a correção." };
    }
    revalidatePath("/rendimentos");
    revalidatePath("/relatorios");
    return { ok: true, message: `${description} corrigido.` };
  }

  try {
    await getRepository().createIncome({
      spaceId: ctx.space.id,
      kind,
      description: description.slice(0, 120),
      amountCents: cents,
      date,
      recurring: String(formData.get("recurring") ?? "") === "on",
      notes: String(formData.get("notes") ?? "").trim().slice(0, 300) || null,
      createdBy: ctx.user.id,
    });
  } catch {
    return { error: "Não consegui gravar. A tabela de rendimentos pode faltar." };
  }

  revalidatePath("/rendimentos");
  revalidatePath("/relatorios");
  return { ok: true, message: `${description} registado.` };
}

export async function deleteIncomeAction(formData: FormData): Promise<void> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return;
  if (ctx.congelado) return;
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await getRepository().deleteIncome(id, ctx.space.id).catch(() => {});
  revalidatePath("/rendimentos");
  revalidatePath("/relatorios");
}
