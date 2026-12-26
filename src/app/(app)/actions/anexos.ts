"use server";

import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { getSpaceContext } from "@/lib/space";
import { porqueNaoGravou } from "@/lib/form-helpers";
import { ESCRITA_CONGELADA } from "@/lib/congelamento";
import { getRepository } from "@/lib/data";
import { readPdfText } from "@/lib/import/read-file";
import {
  caminhoDoAnexo,
  caminhoDoAnexoDaAvaliacao,
  descarregarAnexo,
  removerAnexoDoStorage,
  signedUploadUrl,
} from "@/lib/services/attachments-service";
import { resumirAnexos, resumoAnexosAvailable } from "@/lib/services/resumo-anexos-service";
import { checkAnexo } from "@/lib/domain";
import type { ActionState } from "./_tipos";

export interface AnexoPreparado extends ActionState {
  /** Para onde o browser envia o ficheiro, sem passar por aqui. */
  uploadUrl?: string;
  token?: string;
  anexoId?: string;
}

/**
 * Preparar um anexo: valida, reserva a linha e devolve para onde enviar.
 *
 * **Os bytes nunca passam por aqui.** As Server Actions do Next têm tecto de
 * 1 MB e uma função da Vercel ~4,5 MB; uma escritura digitalizada passa os
 * dois. O que sobe é o nome, o tipo e o tamanho — e é sobre eles que se decide.
 *
 * A linha nasce em `a-enviar` e só passa a `pronto` quando o envio é
 * confirmado. Um anexo que fique pelo caminho não aparece em lado nenhum.
 */
export async function prepararAnexoAction(
  _prev: AnexoPreparado,
  formData: FormData,
): Promise<AnexoPreparado> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Não tens permissão para isto." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };

  const assetId = String(formData.get("assetId") ?? "").trim();
  const fileName = String(formData.get("fileName") ?? "").trim().slice(0, 200);
  const contentType = String(formData.get("contentType") ?? "").trim();
  const sizeBytes = Number(formData.get("sizeBytes") ?? 0);
  if (!assetId || !fileName) return { error: "Falta o ficheiro." };

  const repo = getRepository();
  // O bem tem de ser mesmo deste ambiente: um id vindo do formulário não é
  // prova de nada, e tudo aqui corre com a chave de serviço, que ignora o RLS.
  const bem = (await repo.listAssets(ctx.space.id).catch(() => [])).find((a) => a.id === assetId);
  if (!bem) return { error: "Bem inválido." };

  const doAmbiente = await repo.listAssetAttachments(ctx.space.id).catch(() => []);
  const veredicto = checkAnexo({
    // Sem plano gravado conta como gratuito: um tecto a mais nunca apaga nada,
    // e um tecto a menos deixava passar espaço sem limite.
    plan: ctx.space.plan ?? "free",
    porBem: doAmbiente.filter((a) => a.assetId === assetId).length,
    bytesNoAmbiente: doAmbiente.reduce((s, a) => s + a.sizeBytes, 0),
    bytesDoFicheiro: Number.isFinite(sizeBytes) ? sizeBytes : 0,
    contentType,
  });
  if (!veredicto.allowed) return { error: veredicto.message ?? "Não dá para anexar isto." };

  const anexoId = `anx_${randomUUID()}`;
  // O caminho é construído aqui e nunca recebido: se viesse do cliente, ele
  // escolhia a pasta.
  const storagePath = caminhoDoAnexo(ctx.space.id, assetId, anexoId, contentType);

  const destino = await signedUploadUrl(storagePath);
  if (!destino) return { error: "Não consegui preparar o envio." };

  try {
    await repo.createAssetAttachment({
      id: anexoId,
      spaceId: ctx.space.id,
      assetId,
      fileName,
      contentType,
      sizeBytes: Math.max(0, Math.round(sizeBytes)),
      storagePath,
      status: "a-enviar",
      createdBy: ctx.user.id,
    });
  } catch {
    return { error: "Não consegui gravar o anexo." };
  }

  return { ok: true, uploadUrl: destino.url, token: destino.token, anexoId };
}

/** O envio correu bem: o anexo passa a contar. */
export async function confirmarAnexoAction(anexoId: string): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Não tens permissão para isto." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };
  const id = String(anexoId ?? "").trim();
  if (!id) return { error: "Anexo inválido." };

  const repo = getRepository();
  try {
    await repo.markAssetAttachmentReady(id, ctx.space.id);
  } catch {
    return { error: "Não consegui confirmar o anexo." };
  }
  revalidatePath("/patrimonio");
  // A página do investimento é outra rota: sem isto, o ficheiro ficava
  // guardado e o ecrã onde a pessoa acabou de o largar continuava vazio. O id
  // do bem sai da linha do anexo, não do cliente.
  const anexo = await repo.getAssetAttachment(id, ctx.space.id).catch(() => null);
  if (anexo) revalidatePath(`/patrimonio/ativos/${anexo.assetId}`);
  return { ok: true, message: "Anexo guardado." };
}

/**
 * Apagar um anexo — a linha **e** o ficheiro.
 *
 * Os recibos das despesas ficam no Storage para sempre quando um ambiente é
 * apagado, o que torna falsa a frase "apagamos os teus dados". Com escrituras,
 * que têm morada e número fiscal, seria bem pior.
 */
export async function apagarAnexoAction(formData: FormData): Promise<void> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return;
  if (ctx.congelado) return;
  const id = String(formData.get("id") ?? "").trim();
  if (!id) return;

  const repo = getRepository();
  const anexo = await repo.getAssetAttachment(id, ctx.space.id).catch(() => null);
  if (!anexo) return;

  await repo.deleteAssetAttachment(id, ctx.space.id).catch(() => {});
  await removerAnexoDoStorage(anexo.storagePath);
  revalidatePath("/patrimonio");
  revalidatePath(`/patrimonio/ativos/${anexo.assetId}`);
}

// ---- Anexos de uma avaliação, e o resumo que a IA faz deles -----------------

/**
 * Preparar o envio de um documento para uma avaliação.
 *
 * Mesmo desenho dos anexos dos bens, e pela mesma razão: o ficheiro nunca passa
 * pela app. O servidor emite um URL de envio assinado e o browser fala com o
 * Storage; o que atravessa a app é o nome, o tipo e o tamanho.
 */
export async function prepararAnexoAvaliacaoAction(
  _prev: AnexoPreparado,
  formData: FormData,
): Promise<AnexoPreparado> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Não tens permissão para isto." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };

  const valuationId = String(formData.get("valuationId") ?? "").trim();
  const fileName = String(formData.get("fileName") ?? "").trim().slice(0, 200);
  const contentType = String(formData.get("contentType") ?? "").trim();
  const sizeBytes = Number(formData.get("sizeBytes") ?? 0);
  if (!valuationId || !fileName) return { error: "Falta o ficheiro." };

  const repo = getRepository();
  // A avaliação tem de ser mesmo deste ambiente: um id vindo do formulário não
  // é prova de nada, e tudo aqui corre com a chave de serviço.
  const avaliacao = (await repo.listValuations(ctx.space.id).catch(() => [])).find(
    (v) => v.id === valuationId,
  );
  if (!avaliacao) return { error: "Avaliação inválida." };

  const doAmbiente = await repo.listValuationAttachments(ctx.space.id).catch(() => []);
  const veredicto = checkAnexo({
    plan: ctx.space.plan ?? "free",
    porBem: doAmbiente.filter((a) => a.valuationId === valuationId).length,
    bytesNoAmbiente: doAmbiente.reduce((s, a) => s + a.sizeBytes, 0),
    bytesDoFicheiro: Number.isFinite(sizeBytes) ? sizeBytes : 0,
    contentType,
  });
  if (!veredicto.allowed) return { error: veredicto.message ?? "Não dá para anexar isto." };

  const anexoId = `anx_${randomUUID()}`;
  const storagePath = caminhoDoAnexoDaAvaliacao(ctx.space.id, valuationId, anexoId, contentType);

  const destino = await signedUploadUrl(storagePath);
  if (!destino) return { error: "Não consegui preparar o envio." };

  try {
    await repo.createValuationAttachment({
      id: anexoId,
      spaceId: ctx.space.id,
      valuationId,
      fileName,
      contentType,
      sizeBytes: Math.max(0, Math.round(sizeBytes)),
      storagePath,
      status: "a-enviar",
      createdBy: ctx.user.id,
    });
  } catch {
    return { error: "Não consegui gravar o anexo." };
  }

  return { ok: true, uploadUrl: destino.url, token: destino.token, anexoId };
}

export async function confirmarAnexoAvaliacaoAction(anexoId: string): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Não tens permissão para isto." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };
  const id = String(anexoId ?? "").trim();
  if (!id) return { error: "Anexo inválido." };

  try {
    await getRepository().markValuationAttachmentReady(id, ctx.space.id);
  } catch {
    return { error: "Não consegui confirmar o anexo." };
  }
  revalidatePath("/patrimonio/avaliacoes");
  return { ok: true, message: "Anexo guardado." };
}

export async function apagarAnexoAvaliacaoAction(formData: FormData): Promise<void> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return;
  if (ctx.congelado) return;
  const id = String(formData.get("id") ?? "").trim();
  if (!id) return;

  const repo = getRepository();
  const anexo = await repo.getValuationAttachment(id, ctx.space.id).catch(() => null);
  if (!anexo) return;

  // A linha **e** o ficheiro: um anexo apagado que fica no Storage torna falsa
  // a frase "apagamos os teus dados".
  await repo.deleteValuationAttachment(id, ctx.space.id).catch(() => {});
  await removerAnexoDoStorage(anexo.storagePath);
  revalidatePath("/patrimonio/avaliacoes");
}

/**
 * Ler os anexos e escrever um resumo.
 *
 * **A IA lê texto e devolve prosa. Não devolve número nenhum para a app usar.**
 * Seria fácil pedir-lhe o fluxo de caixa livre e enfiá-lo no DCF, e nesse dia o
 * valor por ação passava a depender de um modelo a ler um PDF. O que entra no
 * cálculo vem da fonte de dados ou do teclado de quem avalia.
 *
 * O texto extraído fica guardado por anexo: na segunda vez não se volta a
 * descarregar nem a ler o ficheiro.
 */
export async function resumirAnexosAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };
  if (!resumoAnexosAvailable()) return { error: "O resumo assistido não está configurado." };

  const id = String(formData.get("id") ?? "").trim();
  if (!id) return { error: "Faltou a avaliação." };

  const repo = getRepository();
  const avaliacao = (await repo.listValuations(ctx.space.id).catch(() => [])).find(
    (v) => v.id === id,
  );
  if (!avaliacao) return { error: "Essa avaliação já não existe." };

  const anexos = (await repo.listValuationAttachments(ctx.space.id, id).catch(() => [])).filter(
    (a) => a.status === "pronto",
  );
  if (anexos.length === 0) return { error: "Ainda não há anexos para ler." };

  const documentos: { fileName: string; texto: string }[] = [];
  for (const a of anexos) {
    // Já lido antes: não se volta a descarregar nem a extrair.
    if (a.extractedText) {
      documentos.push({ fileName: a.fileName, texto: a.extractedText });
      continue;
    }
    const bytes = await descarregarAnexo(a.storagePath);
    if (!bytes) continue;

    let texto = "";
    if (a.contentType === "application/pdf") {
      texto = await readPdfText(bytes).catch(() => "");
    } else if (a.contentType.startsWith("text/")) {
      texto = bytes.toString("utf8");
    }
    // Uma imagem não tem texto para ler, e isso não é um erro — é o que é.
    if (!texto.trim()) continue;

    await repo.setValuationAttachmentText(a.id, ctx.space.id, texto).catch(() => {});
    documentos.push({ fileName: a.fileName, texto });
  }

  const r = await resumirAnexos(avaliacao.name, documentos);
  if (!r.resumo) return { error: r.problem ?? "Não consegui resumir." };

  try {
    await repo.updateValuation(id, ctx.space.id, { aiSummary: r.resumo });
  } catch (e) {
    return { error: porqueNaoGravou(e, "o resumo") };
  }

  revalidatePath("/patrimonio/avaliacoes");
  const ignorados = anexos.length - r.usados;
  return {
    ok: true,
    message:
      ignorados > 0
        ? `Resumi ${r.usados} de ${anexos.length} anexos. ${ignorados === 1 ? "Um ficou" : `${ignorados} ficaram`} de fora por não ter texto que se lesse: digitalizações e imagens não têm.`
        : `Resumi ${r.usados} ${r.usados === 1 ? "anexo" : "anexos"}.`,
  };
}
