"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSpaceContext } from "@/lib/space";
import { normalizeMoney } from "@/lib/form-helpers";
import { ESCRITA_CONGELADA } from "@/lib/congelamento";
import { getRepository } from "@/lib/data";
import type { AvisoRecibo } from "@/lib/aviso-recibo";
import {
  discardReceipt,
  TipoDeReciboRecusado,
  uploadReceipt,
} from "@/lib/services/receipts-service";
import { extractRecibo } from "@/lib/services/recibo-service";
import { readPdfText } from "@/lib/import/read-file";
import { naoCabeNoEnvio } from "@/lib/limites-envio.mjs";
import { hojeEmPortugal, toCents, classify } from "@/lib/domain";
import { buildSplit, categoriaInvalida, semEspaco } from "./_partilhado";
import type { ActionState } from "./_tipos";

/**
 * Junta o recibo a uma despesa **já gravada**, e diz o que falhou.
 *
 * Nunca atira: a despesa está gravada, e um erro aqui fazia a pessoa repeti-la.
 */
async function handleReceipt(
  expenseId: string,
  ctx: Awaited<ReturnType<typeof getSpaceContext>>,
  formData: FormData,
): Promise<AvisoRecibo | null> {
  let enviado: string | null = null;
  try {
    enviado = await uploadReceipt(expenseId, ctx.space.id, formData.get("receipt"));
    if (enviado) await getRepository().setReceiptPath(expenseId, ctx.space.id, enviado);
    return null;
  } catch (e) {
    if (!enviado) return e instanceof TipoDeReciboRecusado ? "recibo-tipo" : "recibo-falhou";
  }
  // O ficheiro subiu e a ligação deu erro. A resposta pode ter-se perdido depois
  // de gravar, por isso confirma-se: só se apaga o que se sabe estar solto.
  try {
    const despesa = await despesaVisivel(ctx, expenseId);
    if (despesa?.receiptPath === enviado) return null;
    if (despesa) await discardReceipt(enviado);
  } catch {
    // Na dúvida fica um ficheiro a mais, e não um recibo a menos.
  }
  return "recibo-falhou";
}

/**
 * Para onde se vai depois de gravar. Se o recibo falhou, é para a edição da
 * própria despesa: é lá que se junta outra vez, sem criar uma segunda. Quem só
 * submete não edita, e fica na lista.
 */
function depoisDeGravar(id: string, aviso: AvisoRecibo | null, podeEditar: boolean): string {
  if (!aviso) return "/despesas";
  return podeEditar ? `/despesas/${id}/editar?aviso=${aviso}` : `/despesas?aviso=${aviso}`;
}

/** O que a leitura de um recibo devolve ao formulário. Nada disto está gravado. */
export interface ReciboPreviewState {
  error?: string;
  proposta?: {
    amountCents: number;
    description: string;
    /** `null` = o recibo não deu data fiável; o formulário usa a de hoje. */
    date: string | null;
    /** Sugerida pelas MESMAS regras determinísticas do import, não pelo modelo. */
    categoryId: string | null;
    avisos: string[];
    /** O que o modelo percebeu do documento, para confirmar que leu o certo. */
    notas: string;
  };
}

const RECIBO_IMAGENS = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;

/**
 * Lê o recibo e PROPÕE a despesa — não grava nada.
 *
 * O contrato é o do contrato de crédito: o modelo copia o que está impresso, o
 * `reviewRecibo` (determinístico, testado) decide o que é utilizável, e a
 * pessoa confirma no formulário. A categoria nem sequer vem do modelo: sai das
 * regras de classificação da app, sobre o nome da loja.
 */
export async function previewReceiptAction(
  _prev: ReciboPreviewState,
  formData: FormData,
): Promise<ReciboPreviewState> {
  await getSpaceContext(); // exige sessão; a leitura não toca no ambiente
  const file = formData.get("receipt");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Escolhe primeiro a fotografia do recibo." };
  }
  const grande = naoCabeNoEnvio([file]);
  if (grande) return { error: grande };

  const hoje = hojeEmPortugal();
  let entrada: import("@/lib/services/recibo-service").ReciboInput;
  if ((RECIBO_IMAGENS as readonly string[]).includes(file.type)) {
    const bytes = Buffer.from(await file.arrayBuffer());
    entrada = {
      kind: "imagem",
      mediaType: file.type as (typeof RECIBO_IMAGENS)[number],
      dataBase64: bytes.toString("base64"),
    };
  } else if (file.type === "application/pdf") {
    const texto = await readPdfText(Buffer.from(await file.arrayBuffer())).catch(() => "");
    entrada = { kind: "texto", texto };
  } else {
    return { error: "Formato não suportado: usa uma fotografia (JPG/PNG) ou um PDF." };
  }

  const lido = await extractRecibo(entrada, hoje);
  if (!lido.proposta) {
    return { error: lido.problem ?? "Não consegui ler este recibo." };
  }

  // A categoria vem das regras da app (as mesmas do import), nunca do modelo.
  const rules = await getRepository().listClassificationRules().catch(() => []);
  const sugestao = classify(lido.proposta.description, rules);

  return {
    proposta: {
      amountCents: lido.proposta.amountCents,
      description: lido.proposta.description,
      date: lido.proposta.date,
      categoryId: sugestao.categoryId ?? null,
      avisos: lido.proposta.avisos,
      notas: lido.notas,
    },
  };
}


const amountField = z.preprocess(
  normalizeMoney,
  z.coerce.number().refine((n) => Number.isFinite(n) && n !== 0, "Valor inválido"),
);

const expenseSchema = z.object({
  description: z.string().trim().min(1, "Descrição obrigatória").max(200),
  amount: amountField,
  transactionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida"),
  categoryId: z.string().optional().nullable(),
  payerId: z.string().min(1),
  kind: z.enum(["shared", "personal"]),
  splitType: z.enum(["EQUAL", "PERCENT", "SOLE"]).default("EQUAL"),
  percentA: z.coerce.number().min(0).max(100).optional(),
  soleMemberId: z.string().optional(),
  visibleToPartner: z.coerce.boolean().optional(),
});

export async function createExpenseAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };
  const cheio = await semEspaco(ctx.space.id, ctx.space.plan, "expenses");
  if (cheio) return { error: cheio };
  // O saldo/divisão é sempre entre os participantes plenos.
  const memberIds = ctx.fullMembers.map((m) => m.id);
  const isSubmitter = ctx.viewerRole === "submitter";

  const parsed = expenseSchema.safeParse({
    description: formData.get("description"),
    amount: formData.get("amount"),
    transactionDate: formData.get("transactionDate"),
    categoryId: formData.get("categoryId") || null,
    payerId: formData.get("payerId"),
    // Um submitter só cria despesas partilhadas (não tem despesas pessoais).
    kind: isSubmitter ? "shared" : formData.get("kind"),
    splitType: formData.get("splitType") || "EQUAL",
    percentA: formData.get("percentA") ?? undefined,
    soleMemberId: formData.get("soleMemberId") ?? undefined,
    visibleToPartner: formData.get("visibleToPartner") === "on",
  });

  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  const data = parsed.data;
  if (!memberIds.includes(data.payerId)) return { error: "Pagador inválido." };
  const semCategoria = await categoriaInvalida(ctx.space.id, data.categoryId);
  if (semCategoria) return { error: semCategoria };

  /**
   * O `approverId` deixou de se pedir: era um campo que prometia um controlo
   * que nunca existiu. O submitter escolhia "quem aprova", mas qualquer membro
   * pleno podia aprovar — e ainda bem, senão umas férias do escolhido
   * encravavam as despesas pendentes. Exigir a escolha era pedir uma decisão
   * que não decidia nada. A despesa de um submitter continua pendente até um
   * membro pleno a aprovar; o campo continua no modelo (despesas antigas
   * têm-no e mostra-se), só não se pede mais.
   */
  const approverId: string | null = null;

  const amountCents = toCents(data.amount);

  const built = buildSplit(data, memberIds, amountCents);
  if ("error" in built) return { error: built.error };
  const split = built.split;

  const created = await getRepository().createExpense({
    spaceId: ctx.space.id,
    description: data.description,
    amountCents,
    currency: "EUR",
    transactionDate: data.transactionDate,
    categoryId: data.categoryId ?? null,
    payerId: data.payerId,
    kind: data.kind,
    split,
    origin: "manual",
    status: "confirmed",
    ownerId: data.kind === "personal" ? ctx.viewerMemberId : data.payerId,
    visibleToPartner: data.kind === "personal" ? Boolean(data.visibleToPartner) : false,
    createdBy: ctx.user.id,
    approvalStatus: isSubmitter ? "pending" : null,
    approverId,
    submittedBy: isSubmitter ? ctx.viewerMemberId : null,
  });
  const aviso = await handleReceipt(created.id, ctx, formData);

  revalidatePath("/dashboard");
  revalidatePath("/despesas");
  redirect(depoisDeGravar(created.id, aviso, !isSubmitter));
}

// ---- Aprovação de despesas submetidas -------------------------------------

/**
 * A despesa, mas só se esta pessoa a puder ver.
 *
 * O `space_id` na escrita prova que a despesa é do ambiente; não prova que seja
 * da conta de quem pede. Uma despesa pessoal que o dono não partilhou não
 * existe para mais ninguém, e o que não se vê também não se edita, não se
 * aprova nem se apaga. É a mesma leitura que a página de edição já faz.
 */
async function despesaVisivel(ctx: Awaited<ReturnType<typeof getSpaceContext>>, id: string) {
  return getRepository().getExpense(id, ctx.space.id, ctx.viewerMemberId);
}

export async function approveExpenseAction(formData: FormData): Promise<void> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return; // só membros plenos aprovam
  if (ctx.congelado) return;
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  // Só o que foi submetido e ainda espera: o resto não passa por aqui.
  if ((await despesaVisivel(ctx, id))?.approvalStatus !== "pending") return;
  await getRepository().setExpenseApproval(id, ctx.space.id, "approved");
  revalidatePath("/dashboard");
  revalidatePath("/despesas");
  revalidatePath("/saldo");
  revalidatePath("/aprovacoes");
}

export async function rejectExpenseAction(formData: FormData): Promise<void> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return;
  if (ctx.congelado) return;
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  // Só o que foi submetido e ainda espera: o resto não passa por aqui.
  if ((await despesaVisivel(ctx, id))?.approvalStatus !== "pending") return;
  await getRepository().setExpenseApproval(id, ctx.space.id, "rejected");
  revalidatePath("/dashboard");
  revalidatePath("/despesas");
  revalidatePath("/saldo");
  revalidatePath("/aprovacoes");
}

export async function updateExpenseAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };
  const memberIds = ctx.fullMembers.map((m) => m.id);
  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "Despesa inválida." };
  const existente = await despesaVisivel(ctx, id);
  if (!existente) return { error: "Despesa não encontrada." };

  const parsed = expenseSchema.safeParse({
    description: formData.get("description"),
    amount: formData.get("amount"),
    transactionDate: formData.get("transactionDate"),
    categoryId: formData.get("categoryId") || null,
    payerId: formData.get("payerId"),
    kind: formData.get("kind"),
    splitType: formData.get("splitType") || "EQUAL",
    percentA: formData.get("percentA") ?? undefined,
    soleMemberId: formData.get("soleMemberId") ?? undefined,
    visibleToPartner: formData.get("visibleToPartner") === "on",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  const data = parsed.data;
  if (!memberIds.includes(data.payerId)) return { error: "Pagador inválido." };
  const semCategoria = await categoriaInvalida(ctx.space.id, data.categoryId);
  if (semCategoria) return { error: semCategoria };

  const amountCents = toCents(data.amount);
  // "Como está": quotas, valores fixos ou percentagens que este formulário não
  // sabe escrever. Corrigir uma gralha no nome não pode mudar quem deve o quê.
  const manter = formData.get("manterDivisao") === "1" && data.kind === "shared" && existente.kind === "shared";
  const fixos = existente.split.type === "FIXED" && existente.amountCents !== amountCents;
  if (manter && fixos) {
    return { error: "Esta despesa divide-se por valores certos, e deixaram de somar o total. Escolhe outra forma de dividir." };
  }
  const built = manter ? { split: existente.split } : buildSplit(data, memberIds, amountCents);
  if ("error" in built) return { error: built.error };
  const split = built.split;

  // Uma pessoal que o dono tornou visível continua a ser dele depois de outra
  // pessoa a corrigir. E é o dono que decide se se vê (REQ-PRIV-2).
  const deOutraPessoa =
    existente.kind === "personal" && existente.ownerId !== ctx.viewerMemberId;
  const donoDaPessoal = deOutraPessoa ? existente.ownerId : ctx.viewerMemberId;
  const visivel = deOutraPessoa ? existente.visibleToPartner : data.visibleToPartner;

  await getRepository().updateExpense(id, ctx.space.id, {
    description: data.description,
    amountCents,
    transactionDate: data.transactionDate,
    categoryId: data.categoryId ?? null,
    payerId: data.payerId,
    kind: data.kind,
    split,
    ownerId: data.kind === "personal" ? donoDaPessoal : data.payerId,
    visibleToPartner: data.kind === "personal" ? Boolean(visivel) : false,
  });
  const aviso = await handleReceipt(id, ctx, formData);

  revalidatePath("/dashboard");
  revalidatePath("/despesas");
  revalidatePath("/saldo");
  redirect(depoisDeGravar(id, aviso, true));
}

export async function deleteExpenseAction(formData: FormData): Promise<void> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return;
  if (ctx.congelado) return;
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  if (!(await despesaVisivel(ctx, id))) return;
  await getRepository().softDeleteExpense(id, ctx.space.id, ctx.user.id);
  revalidatePath("/dashboard");
  revalidatePath("/despesas");
  revalidatePath("/saldo");
  redirect("/despesas");
}
