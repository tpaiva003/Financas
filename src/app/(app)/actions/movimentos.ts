"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSpaceContext } from "@/lib/space";
import { porqueNaoGravou } from "@/lib/form-helpers";
import { ESCRITA_CONGELADA } from "@/lib/congelamento";
import { getRepository } from "@/lib/data";
import { investimentosSemMovimentos } from "@/lib/services/movimentos-em-falta";
import {
  hojeEmPortugal,
  toCents,
  isForeign,
  toEurCents,
  ratioValido,
  ratioPorExtenso,
  ficaVazio,
  primeiroMovimento,
} from "@/lib/domain";
import { fotografarDepoisDoMovimento, parseMoney, parseNumber } from "./_partilhado";
import type { ActionState } from "./_tipos";

/**
 * Criar de uma vez as compras que faltam aos investimentos antigos.
 *
 * **O que isto arranja.** Antes de registar um investimento passar a criar o
 * movimento, o formulário gravava só a posição no bem. Esses investimentos
 * ficaram com o histórico vazio: sem TIR, sem TWR, sem comparação com o índice.
 * Isto cria-lhes a compra que sempre existiu na cabeça de quem a registou.
 *
 * **A data vem de quem sabe, nunca da app.** É ela que diz quanto tempo o
 * dinheiro esteve a render, e inventá-la daria uma TIR absurda com ar de conta
 * feita. Cada bem traz a sua no formulário — já preenchida quando o bem a tem —
 * e um bem sem data escolhida é simplesmente saltado.
 *
 * **A posição passa para o movimento.** As unidades e o custo saem do bem
 * quando a compra fica gravada: ter as duas coisas escritas é ter duas versões
 * da mesma verdade, e elas divergem à primeira correção.
 */
export async function criarMovimentosEmFaltaAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };

  const repo = getRepository();
  const emFalta = await investimentosSemMovimentos(ctx.space.id);
  if (emFalta.length === 0) return { ok: true, message: "Já não faltava nenhum." };

  let criados = 0;
  let semData = 0;
  for (const bem of emFalta) {
    const data = String(formData.get(`data-${bem.id}`) ?? "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) {
      semData += 1;
      continue;
    }

    const movimento = primeiroMovimento({
      quantity: bem.quantity,
      unitCostCents: bem.unitCostCents,
      purchasedAt: data,
      hoje: hojeEmPortugal(),
    });
    if (!movimento) continue;

    try {
      await repo.createAssetTrade({
        spaceId: ctx.space.id,
        assetId: bem.id,
        date: movimento.date,
        kind: "compra",
        quantity: movimento.quantity,
        unitPriceCents: movimento.unitPriceCents,
        amountCents: movimento.amountCents,
        notes: null,
        createdBy: ctx.user.id,
      });
      // Só depois de a compra estar gravada: ao contrário, uma falha aqui
      // deixava o bem sem posição nenhuma.
      await repo.updateAsset(bem.id, ctx.space.id, { quantity: null, unitCostCents: null });
      criados += 1;
    } catch (e) {
      return { error: porqueNaoGravou(e) };
    }
  }

  if (criados === 0) return { error: "Indica a data de compra de pelo menos um." };

  await fotografarDepoisDoMovimento(ctx.space.id);
  revalidatePath("/patrimonio");
  revalidatePath("/dashboard");
  const partes = [
    criados === 1 ? "Uma compra registada" : `${criados} compras registadas`,
  ];
  if (semData > 0) {
    partes.push(
      semData === 1
        ? "ficou um por data escrever"
        : `ficaram ${semData} por data escrever`,
    );
  }
  return { ok: true, message: `${partes.join(", ")}.` };
}

// ---- Movimentos dos investimentos -----------------------------------------

const TRADE_KINDS = ["compra", "venda", "dividendo", "custo"] as const;

/**
 * Regista uma compra, venda, dividendo ou custo com data.
 *
 * O valor guardado é sempre em euros. Se a operação foi noutra moeda, converte-se
 * aqui com a taxa indicada e guarda-se também o valor original, para o registo
 * se poder conferir depois sem refazer contas.
 */
export async function addAssetTradeAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };

  const assetId = String(formData.get("assetId") ?? "").trim();
  if (!assetId) return { error: "Falta o investimento." };
  // Um id vindo do formulário não é prova de nada: sem isto, um movimento
  // podia ficar pendurado num ativo de outro ambiente — linha fantasma que
  // nenhuma UI mostra mas que fica na base de dados.
  const ativos = await getRepository().listAssets(ctx.space.id);
  if (!ativos.some((a) => a.id === assetId)) return { error: "Investimento inválido." };

  /**
   * A corrigir um movimento já registado, em vez de acrescentar um.
   *
   * É o mesmo caminho de propósito: as regras que impedem gravar dólares como
   * euros, ou um movimento sem valor, têm de valer tanto a criar como a
   * corrigir. Duas validações separadas divergem ao segundo mês.
   */
  const tradeId = String(formData.get("tradeId") ?? "").trim();

  const rawKind = String(formData.get("kind") ?? "compra");
  const kind = (TRADE_KINDS as readonly string[]).includes(rawKind)
    ? (rawKind as (typeof TRADE_KINDS)[number])
    : "compra";

  const date = String(formData.get("date") ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Indica a data." };

  const quantity = parseNumber(formData.get("quantity"));
  const unitPrice = parseNumber(formData.get("unitPrice"));
  const amount = parseMoney(formData.get("amount"));

  if ((kind === "compra" || kind === "venda") && (quantity === null || quantity <= 0)) {
    return { error: "Indica quantas unidades." };
  }

  // O valor pode vir escrito, ou sair de unidades x preço.
  const rawAmount =
    amount !== null && amount !== 0
      ? Math.abs(toCents(amount))
      : quantity !== null && unitPrice !== null
        ? Math.abs(Math.round(quantity * toCents(unitPrice)))
        : null;
  if (rawAmount === null || rawAmount <= 0) {
    return { error: "Indica o valor, ou o preço por unidade." };
  }

  const currency = String(formData.get("currency") ?? "EUR").trim().toUpperCase();
  const foreign = isForeign(currency);
  const fxRate = parseNumber(formData.get("fxRate"));

  let amountCents = rawAmount;
  if (foreign) {
    if (fxRate === null || fxRate <= 0) {
      return { error: `Indica a taxa de câmbio de ${currency} para euro.` };
    }
    const eur = toEurCents(rawAmount, fxRate);
    if (eur === null || eur <= 0) return { error: "Taxa de câmbio inválida." };
    amountCents = eur;
  }

  const dados = {
    spaceId: ctx.space.id,
      assetId,
      date,
      kind,
      quantity: kind === "compra" || kind === "venda" ? quantity : null,
      // O preço por unidade fica em euros, como o resto.
      unitPriceCents:
        quantity && quantity > 0 && (kind === "compra" || kind === "venda")
          ? Math.round(amountCents / quantity)
          : null,
      amountCents,
      currency: foreign ? currency : null,
      originalAmountCents: foreign ? rawAmount : null,
      fxRate: foreign ? fxRate : null,
      notes: String(formData.get("notes") ?? "").trim().slice(0, 300) || null,
      createdBy: ctx.user.id,
  };

  try {
    if (tradeId) {
      // O `space_id` filtra a escrita: um id vindo do formulário não é prova
      // de nada, e tudo aqui corre com a chave de serviço, que ignora o RLS.
      await getRepository().updateAssetTrade(tradeId, ctx.space.id, dados);
    } else {
      await getRepository().createAssetTrade(dados);
    }
  } catch (e) {
    // O motivo por extenso, e não "não consegui". Este ecrã já custou duas
    // rondas de adivinhação: a mensagem genérica servia tanto para uma coluna
    // que não existe como para uma migração por correr, e não distinguia
    // nenhuma das duas de um problema de rede.
    return { error: porqueNaoGravou(e, "o movimento") };
  }

  await fotografarDepoisDoMovimento(ctx.space.id);
  revalidatePath("/patrimonio");
  return { ok: true, message: tradeId ? "Movimento corrigido." : "Movimento registado." };
}

/**
 * Apagar um movimento e, quando era o último, o ativo que ele sustentava.
 *
 * **Porque é que o ativo vai atrás.** Um investimento registado pelo formulário
 * nasce com a sua compra: as unidades e o custo vivem no movimento, não no bem.
 * Apagar essa compra não deixa o ativo "a zero" — deixa uma linha sem nada, que
 * continua na carteira a dizer que vale zero e que ninguém percebe de onde veio.
 *
 * **Mas nunca por decisão da app.** Só se apaga o ativo quando quem carregou no
 * botão foi avisado de que era isso que ia acontecer (`apagarAtivo`), e mesmo
 * assim as condições são reconfirmadas aqui: uma posição escrita à mão sobrevive
 * sempre aos movimentos, e um pedido antigo de uma página desatualizada não pode
 * levar à frente um ativo que entretanto ganhou mais movimentos.
 */
export async function deleteAssetTradeAction(formData: FormData): Promise<void> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return;
  if (ctx.congelado) return;
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const repo = getRepository();
  const assetId = String(formData.get("assetId") ?? "").trim();
  const pediramApagarOAtivo = String(formData.get("apagarAtivo") ?? "") === "1";

  await repo.deleteAssetTrade(id, ctx.space.id).catch(() => {});

  let apagou = false;
  if (pediramApagarOAtivo && assetId) {
    // O ativo tem de ser mesmo deste ambiente: um id vindo de um formulário não
    // é prova de nada, e tudo aqui corre com a chave de serviço.
    const bem = (await repo.listAssets(ctx.space.id).catch(() => [])).find(
      (a) => a.id === assetId,
    );
    if (bem && bem.kind === "investimento") {
      const sobram = await repo.listAssetTrades(ctx.space.id, assetId).catch(() => [null]);
      if (ficaVazio(bem, sobram)) {
        await repo.deleteAsset(assetId, ctx.space.id).catch(() => {});
        apagou = true;
      }
    }
  }

  await fotografarDepoisDoMovimento(ctx.space.id);
  revalidatePath("/patrimonio");
  // A página do ativo deixou de existir: ficar nela dava um 404 a seguir a uma
  // ação que correu bem.
  if (apagou) redirect("/patrimonio/ativos");
}

// ---- Desdobramentos ---------------------------------------------------------

/**
 * Confirmar um desdobramento que a app detetou, ou registar um à mão.
 *
 * **Confirmar, e não aplicar sozinho.** A app sabe reconhecer a assinatura — uma
 * venda e uma compra no mesmo dia, pelo mesmo dinheiro, com quantidades
 * diferentes — mas essa assinatura também serve a uma venda e uma recompra a
 * sério feitas ao cêntimo. Transformá-la num desdobramento sem perguntar
 * apagava uma mais-valia real que alguém tem de declarar.
 *
 * **As duas pernas do par são apagadas.** Não são negócios: não saiu nem entrou
 * dinheiro nenhum da conta naquele dia. Deixá-las lá era manter a mais-valia
 * inventada e o investido inflacionado, que é o problema todo. O que se perde é
 * o registo de duas linhas que a corretora escreveu para descrever uma operação
 * que agora está descrita melhor — e o desdobramento fica gravado com a data e
 * o fator, por isso a operação continua no historial.
 */
export async function confirmarSplitAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };

  const assetId = String(formData.get("assetId") ?? "").trim();
  const date = String(formData.get("date") ?? "").trim();
  const ratio = parseNumber(formData.get("ratio"));
  if (!assetId || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Desdobramento inválido." };
  if (ratio === null || !ratioValido(ratio)) {
    return { error: "O fator não faz sentido. Num 20:1 escreve-se 20; num 1:10, 0,1." };
  }

  const repo = getRepository();
  // O bem tem de ser mesmo deste ambiente: um id de um formulário não é prova
  // de nada, e tudo aqui corre com a chave de serviço, que ignora o RLS.
  const bem = (await repo.listAssets(ctx.space.id).catch(() => [])).find((a) => a.id === assetId);
  if (!bem) return { error: "Investimento inválido." };

  // As duas pernas, quando isto veio de uma deteção. Confrontadas com os
  // movimentos deste ativo antes de se apagar seja o que for.
  const idsParaApagar = [String(formData.get("vendaId") ?? ""), String(formData.get("compraId") ?? "")]
    .map((s) => s.trim())
    .filter(Boolean);
  const movimentos = await repo.listAssetTrades(ctx.space.id, assetId).catch(() => []);
  const validos = new Set(movimentos.map((t) => t.id));

  try {
    await repo.createAssetSplit({
      spaceId: ctx.space.id,
      assetId,
      date,
      ratio,
      createdBy: ctx.user.id,
    });
    for (const id of idsParaApagar) {
      if (validos.has(id)) await repo.deleteAssetTrade(id, ctx.space.id);
    }
  } catch (e) {
    return { error: porqueNaoGravou(e, "o desdobramento") };
  }

  await fotografarDepoisDoMovimento(ctx.space.id);
  revalidatePath("/patrimonio");
  revalidatePath(`/patrimonio/ativos/${assetId}`);
  return { ok: true, message: `Desdobramento de ${ratioPorExtenso(ratio)} registado.` };
}

/** Desfazer um desdobramento. As unidades voltam ao que estavam registadas. */
export async function apagarSplitAction(formData: FormData): Promise<void> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return;
  if (ctx.congelado) return;
  const id = String(formData.get("id") ?? "").trim();
  const assetId = String(formData.get("assetId") ?? "").trim();
  if (!id) return;
  await getRepository().deleteAssetSplit(id, ctx.space.id).catch(() => {});
  await fotografarDepoisDoMovimento(ctx.space.id);
  revalidatePath("/patrimonio");
  if (assetId) revalidatePath(`/patrimonio/ativos/${assetId}`);
}
