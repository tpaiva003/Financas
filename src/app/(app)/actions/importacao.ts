"use server";

import { revalidatePath } from "next/cache";
import { getSpaceContext, getTargetSpace } from "@/lib/space";
import { ESCRITA_CONGELADA } from "@/lib/congelamento";
import { getRepository } from "@/lib/data";
import {
  buildImportPreview,
  commitImport,
  descreverImportacao,
  ImportError,
} from "@/lib/services/import-service";
import type {
  ImportCommitPayload,
  ImportPreview,
  ImportUnknownSample,
  ManualMapping,
} from "@/lib/import/types";
import type { ActionState } from "./_tipos";

// ---- Importação de extratos (REQ-IMP) -------------------------------------

export interface ImportPreviewState {
  error?: string;
  preview?: ImportPreview;
  /**
   * Primeiras linhas de um ficheiro que não foi reconhecido, para o utilizador
   * indicar as colunas à mão (e a app aprender o banco).
   */
  sample?: ImportUnknownSample | null;
}

/**
 * Colunas indicadas à mão na UI. Só são usadas se vier a linha de cabeçalho e,
 * pelo menos, data + descrição + (valor OU débito/crédito).
 */
function readManualMapping(formData: FormData): ManualMapping | null {
  if (String(formData.get("manual") ?? "") !== "1") return null;
  const num = (name: string, fallback = -1) => {
    const raw = String(formData.get(name) ?? "").trim();
    if (raw === "") return fallback;
    const n = Number(raw);
    return Number.isFinite(n) ? n : fallback;
  };
  const mapping: ManualMapping = {
    headerRow: Math.max(0, num("headerRow", 0)),
    dateCol: num("dateCol"),
    descriptionCol: num("descriptionCol"),
    amountCol: num("amountCol"),
    debitCol: num("debitCol"),
    creditCol: num("creditCol"),
    invertSign: String(formData.get("invertSign") ?? "") === "on",
  };
  if (mapping.dateCol < 0 || mapping.descriptionCol < 0) return null;
  if (mapping.amountCol < 0 && mapping.debitCol < 0 && mapping.creditCol < 0) return null;
  return mapping;
}

/** Ambientes do utilizador onde ele pode criar despesas (exclui submitters). */
async function resolveWritableSpaces(ctx: Awaited<ReturnType<typeof getSpaceContext>>) {
  const resolved = await Promise.all(ctx.spaces.map((s) => getTargetSpace(ctx, s.id)));
  return resolved.flatMap((t) => (t && t.viewerRole !== "submitter" ? [t] : []));
}

export async function previewImportAction(
  _prev: ImportPreviewState,
  formData: FormData,
): Promise<ImportPreviewState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };

  const files = formData.getAll("file").filter((f): f is File => f instanceof File);
  if (files.length === 0) return { error: "Escolhe pelo menos um ficheiro." };
  const source = String(formData.get("source") || "outro");
  const account = String(formData.get("account") || "").trim() || null;

  // Cada linha pode ir para um ambiente diferente: resolvemos todos aqueles
  // onde o utilizador pode mesmo escrever.
  const targets = await resolveWritableSpaces(ctx);
  if (targets.length === 0) return { error: "Não tens ambientes onde importar." };
  const requested = String(formData.get("spaceId") || ctx.space.id);
  const defaultSpaceId = targets.some((t) => t.space.id === requested)
    ? requested
    : targets[0]!.space.id;

  try {
    const preview = await buildImportPreview({
      files,
      source,
      account,
      targets,
      defaultSpaceId,
      manualMapping: readManualMapping(formData),
    });
    return { preview };
  } catch (e) {
    // Ficheiro por reconhecer: devolvemos a amostra para o utilizador mapear.
    if (e instanceof ImportError) return { error: e.message, sample: e.sample ?? null };
    return { error: "Não consegui processar o ficheiro." };
  }
}

/**
 * Reportar um banco que ainda não sabemos ler. Cai na caixa de mensagens, com o
 * que o utilizador escolheu partilhar sobre a estrutura do ficheiro.
 */
export async function reportMissingBankAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  const bank = String(formData.get("bank") ?? "").trim().slice(0, 100);
  if (!bank) return { error: "Diz-nos qual é o banco." };

  const note = String(formData.get("note") ?? "").trim().slice(0, 1000);
  // Só as colunas, e só as que o utilizador viu no ecrã antes de enviar.
  const structure = String(formData.get("structure") ?? "").trim().slice(0, 2000);
  const fileType = String(formData.get("fileType") ?? "").trim().slice(0, 40);

  const message = [
    `Banco em falta: ${bank}`,
    fileType ? `Tipo de ficheiro: ${fileType}` : null,
    note ? `Nota: ${note}` : null,
    structure ? `Colunas do ficheiro:\n${structure}` : null,
  ]
    .filter(Boolean)
    .join("\n\n");

  try {
    await getRepository().createContactMessage({
      name: ctx.user.name ?? null,
      email: ctx.user.email,
      message,
    });
  } catch {
    return { error: "Não consegui enviar o pedido. Tenta outra vez." };
  }
  return { ok: true, message: "Pedido enviado. Vamos ver esse banco." };
}

// ---- Lembretes de importação ----------------------------------------------

/** Define (ou atualiza) a periodicidade de importação de um banco. */
export async function saveImportReminderAction(formData: FormData): Promise<void> {
  const ctx = await getSpaceContext();
  const target = await getTargetSpace(ctx, String(formData.get("spaceId") || ctx.space.id));
  if (!target || target.viewerRole === "submitter") return;
  // O que conta é o ambiente de destino: escrever para um ambiente congelado é
  // uma escrita nesse ambiente, mesmo quando o aberto no ecrã é outro.
  if (target.congelado) return;

  const source = String(formData.get("source") ?? "").trim();
  if (!source) return;
  const raw = String(formData.get("frequency") ?? "monthly");
  const frequency = (["weekly", "monthly", "quarterly"] as const).includes(
    raw as "weekly" | "monthly" | "quarterly",
  )
    ? (raw as "weekly" | "monthly" | "quarterly")
    : "monthly";

  await getRepository()
    .upsertImportReminder({
      spaceId: target.space.id,
      source,
      label: String(formData.get("label") ?? "").trim() || null,
      frequency,
      active: true,
      createdBy: ctx.user.id,
    })
    .catch(() => {
      // Tabela por criar: o resto da app continua a funcionar.
    });
  revalidatePath("/importar");
  revalidatePath("/dashboard");
}

export async function deleteImportReminderAction(formData: FormData): Promise<void> {
  const ctx = await getSpaceContext();
  const target = await getTargetSpace(ctx, String(formData.get("spaceId") || ctx.space.id));
  if (!target || target.viewerRole === "submitter") return;
  // O que conta é o ambiente de destino: escrever para um ambiente congelado é
  // uma escrita nesse ambiente, mesmo quando o aberto no ecrã é outro.
  if (target.congelado) return;
  const source = String(formData.get("source") ?? "").trim();
  if (!source) return;
  await getRepository().deleteImportReminder(target.space.id, source).catch(() => {});
  revalidatePath("/importar");
  revalidatePath("/dashboard");
}

export async function commitImportAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };

  let payload: ImportCommitPayload;
  try {
    payload = JSON.parse(String(formData.get("payload") ?? "")) as ImportCommitPayload;
  } catch {
    return { error: "Dados de importação inválidos." };
  }

  // As linhas podem ir para vários ambientes; só passam os que o utilizador tem.
  const targets = await resolveWritableSpaces(ctx);
  if (targets.length === 0) return { error: "Não tens ambientes onde importar." };
  const requested = payload.defaultSpaceId || ctx.space.id;
  const defaultSpaceId = targets.some((t) => t.space.id === requested)
    ? requested
    : targets[0]!.space.id;

  try {
    const resultado = await commitImport({
      payload,
      targets,
      defaultSpaceId,
      userId: ctx.user.id,
    });
    revalidatePath("/importar");
    revalidatePath("/despesas");
    revalidatePath("/dashboard");
    revalidatePath("/saldo");
    // Uma falha a meio também passa por aqui: o que entrou tem de aparecer.
    const message = descreverImportacao(resultado);
    return resultado.falhou ? { error: message } : { ok: true, message };
  } catch (e) {
    if (e instanceof ImportError) return { error: e.message };
    return { error: "Não consegui importar as despesas." };
  }
}

/** Anula um lote de importação: as despesas que criou são eliminadas. */
export async function undoImportBatchAction(formData: FormData): Promise<void> {
  const ctx = await getSpaceContext();
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  // O lote pode pertencer a outro ambiente do utilizador.
  const target = await getTargetSpace(ctx, String(formData.get("spaceId") || ctx.space.id));
  if (!target || target.viewerRole === "submitter") return;
  // O que conta é o ambiente de destino: escrever para um ambiente congelado é
  // uma escrita nesse ambiente, mesmo quando o aberto no ecrã é outro.
  if (target.congelado) return;

  await getRepository().undoImportBatch(id, target.space.id, ctx.user.id);
  revalidatePath("/importar");
  revalidatePath("/despesas");
  revalidatePath("/dashboard");
  revalidatePath("/saldo");
}
