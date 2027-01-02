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
import { lerPayloadDoExtrato } from "@/lib/import/payload";
import type {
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

/**
 * Ambientes do utilizador onde ele pode criar despesas (exclui submitters).
 *
 * Os congelados vêm à parte e não desaparecem: quem os pede tem de ouvir o
 * motivo, em vez de ver as linhas irem parar a outro sítio.
 */
async function resolveWritableSpaces(ctx: Awaited<ReturnType<typeof getSpaceContext>>) {
  const resolved = await Promise.all(ctx.spaces.map((s) => getTargetSpace(ctx, s.id)));
  const meus = resolved.flatMap((t) => (t && t.viewerRole !== "submitter" ? [t] : []));
  return {
    targets: meus.filter((t) => !t.congelado),
    congelados: meus.filter((t) => t.congelado).map((t) => t.space),
  };
}

/** A recusa, se algum dos ambientes pedidos estiver congelado. */
function recusaPorCongelamento(
  congelados: { id: string; name: string }[],
  pedidos: Iterable<string>,
): string | null {
  const ids = new Set(pedidos);
  const nomes = congelados.filter((s) => ids.has(s.id)).map((s) => s.name);
  if (nomes.length === 0) return null;
  return (
    (nomes.length === 1
      ? `O ambiente ${nomes[0]} está congelado por inatividade e só se pode consultar.`
      : `Os ambientes ${nomes.join(", ")} estão congelados por inatividade e só se podem consultar.`) +
    " Não foi importado nada. Escolhe outro destino, ou abre-o e carrega em «Reativar»."
  );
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
  const { targets, congelados } = await resolveWritableSpaces(ctx);
  const requested = String(formData.get("spaceId") || ctx.space.id);
  const recusa = recusaPorCongelamento(congelados, [requested]);
  if (recusa) return { error: recusa };
  if (targets.length === 0) return { error: "Não tens ambientes onde importar." };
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

  const lido = lerPayloadDoExtrato(formData.get("payload"));
  if ("error" in lido) return lido;
  const payload = lido.dados;

  // As linhas podem ir para vários ambientes; só passam os que o utilizador tem.
  const { targets, congelados } = await resolveWritableSpaces(ctx);
  const requested = payload.defaultSpaceId || ctx.space.id;
  // Um ambiente pode ter congelado entre a pré-visualização e a confirmação.
  const recusa = recusaPorCongelamento(congelados, [
    requested,
    ...payload.rows.map((r) => r.spaceId),
  ]);
  if (recusa) return { error: recusa };
  if (targets.length === 0) return { error: "Não tens ambientes onde importar." };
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

/**
 * Anula um lote de importação: as despesas que criou são eliminadas.
 *
 * Só quem importou, e quem o garante é o repositório: um lote pode trazer
 * despesas pessoais que os outros nem sabem que lá estão.
 */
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
