"use server";

import { quantos } from "@/lib/texto";
import { revalidatePath } from "next/cache";
import { getSpaceContext } from "@/lib/space";
import { ESCRITA_CONGELADA } from "@/lib/congelamento";
import { getRepository } from "@/lib/data";
import { suggestTicker, tickerSuggestAvailable } from "@/lib/services/ticker-suggest";
import { refreshAssetPrice, refreshStalePrices } from "@/lib/services/quotes-service";
import { normalizeSymbol } from "@/lib/domain";
import type { ActionState } from "./_tipos";

/**
 * Só o símbolo de bolsa, a partir da ficha do investimento.
 *
 * **Porque é que isto existe.** O campo do símbolo só vivia no formulário
 * completo do bem, escondido atrás do "Editar" de uma linha noutra página — e a
 * própria ficha mandava a pessoa lá ("Indica-o em Ativos, no Editar deste
 * investimento"), o que é uma instrução e não um campo. Quem está a olhar para
 * "sem cotação" está no sítio onde o quer resolver.
 *
 * Grava e vai logo buscar o preço: o símbolo existe para isso, e gravá-lo sem
 * ir buscar deixava o ecrã exactamente como estava.
 */
export async function updateAssetSymbolAction(formData: FormData): Promise<void> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return;
  if (ctx.congelado) return;
  const id = String(formData.get("id") ?? "").trim();
  if (!id) return;

  const symbol = normalizeSymbol(String(formData.get("symbol") ?? ""));
  // Apagar o símbolo é uma escolha legítima: um ticker errado tira-se assim.
  await getRepository()
    .updateAsset(id, ctx.space.id, { symbol: symbol ?? null })
    .catch(() => {});
  if (symbol) await refreshAssetPrice(id, ctx.space.id, symbol).catch(() => null);

  revalidatePath("/patrimonio");
  revalidatePath(`/patrimonio/ativos/${id}`);
}

/**
 * Vai buscar a cotação do símbolo e grava-a como preço atual.
 *
 * Se a fonte não souber o símbolo, ou estiver em baixo, o preço fica como
 * estava. Um preço velho identificado como velho é informação; um preço
 * inventado não é.
 */
export async function fetchAssetQuoteAction(formData: FormData): Promise<void> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return;
  if (ctx.congelado) return;
  const id = String(formData.get("id") ?? "");
  const symbol = String(formData.get("symbol") ?? "").trim();
  if (!id || !symbol) return;
  await refreshAssetPrice(id, ctx.space.id, symbol).catch(() => null);
  revalidatePath("/patrimonio");
  revalidatePath(`/patrimonio/ativos/${id}`);
}

/**
 * Sugere um símbolo de bolsa para um investimento, a partir do nome.
 *
 * Um produto importado vem com o nome que a corretora lhe dá e sem símbolo, e
 * sem símbolo não há cotação, nem preço atual, nem ganho, nem TWR. Escrever
 * dezenas de tickers à mão depois de uma importação não é trabalho que se peça.
 *
 * **A sugestão nunca se aplica sozinha.** Vem para confirmação, e o símbolo já
 * foi verificado contra a fonte de cotações antes de chegar aqui — mas um ticker
 * que existe e é da empresa errada passa nessa verificação e daria um preço
 * plausível todos os dias, sem ninguém desconfiar. A última palavra é de quem
 * conhece a carteira.
 */
export interface SuggestSymbolState extends ActionState {
  /** A proposta, para o ecrã poder oferecer um botão que a grava. */
  proposal?: SymbolProposal;
}

export async function suggestAssetSymbolAction(
  _prev: SuggestSymbolState,
  formData: FormData,
): Promise<SuggestSymbolState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Não tens permissão para isto." };

  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "Investimento inválido." };

  const assets = await getRepository().listAssets(ctx.space.id).catch(() => []);
  const asset = assets.find((a) => a.id === id);
  if (!asset) return { error: "Investimento inválido." };

  const r = await suggestTicker(asset.name, asset.exchange).catch(() => null);
  if (!r || !r.suggestion) {
    return { error: r?.problem ?? "Não consegui sugerir um símbolo." };
  }

  const s = r.suggestion;
  const moeda = s.currencyConfirmada && s.currencyConfirmada !== "EUR" ? ` em ${s.currencyConfirmada}` : "";
  return {
    ok: true,
    message: `${s.symbol}${moeda} (${s.bolsa}). ${s.porque}`,
    // A proposta desce inteira para o ecrã. Continua a ser preciso confirmar —
    // ver o cabeçalho — mas confirmar passa a ser carregar num botão que diz o
    // símbolo, em vez de o copiar à mão para outro ecrã.
    proposal: {
      assetId: asset.id,
      assetName: asset.name,
      symbol: s.symbol,
      bolsa: s.bolsa,
      moeda: s.currencyConfirmada || s.moeda,
      porque: s.porque,
      lastDate: s.lastDate,
    },
  };
}

/** Uma proposta de símbolo, já verificada contra a fonte, à espera de confirmação. */
export interface SymbolProposal {
  assetId: string;
  assetName: string;
  symbol: string;
  bolsa: string;
  moeda: string;
  porque: string;
  lastDate: string | null;
}

export interface SuggestMissingState extends ActionState {
  proposals?: SymbolProposal[];
  /** Ativos sem símbolo para os quais não houve proposta, e porquê. */
  semProposta?: { assetName: string; problem: string }[];
}

/** Quantos ativos se processam de uma vez. Acima disto é uma espera absurda. */
const MAX_SUGESTOES = 25;
/** Quantas chamadas em paralelo. Serve para não afogar a API nem a fonte. */
const LOTE = 4;

/**
 * Sugere símbolos para **todos** os investimentos que não têm nenhum.
 *
 * **Porquê existir, ao lado do botão de cada ficha.** Uma importação de
 * corretora cria dezenas de ativos de uma vez, todos sem símbolo — e sem símbolo
 * não há cotação, nem preço atual, nem ganho, nem TWR. Abrir quarenta fichas
 * para carregar quarenta vezes no mesmo botão não é trabalho que se peça a
 * ninguém, e o resultado previsível é a carteira ficar por atualizar.
 *
 * **Não corre durante a importação, de propósito.** Uma chamada ao modelo por
 * produto tornaria a pré-visualização lenta ao ponto de parecer avariada, e
 * amarrava um caminho que tem de funcionar sempre (importar) a um que é
 * opcional (sugerir). Corre quando alguém pede, sobre o que já está gravado.
 *
 * **Nada é aplicado aqui.** Devolve propostas para se escolherem uma a uma. Um
 * ticker que existe mas é de outra empresa passa na verificação contra a fonte e
 * daria um preço plausível todos os dias, para sempre, sem ninguém desconfiar.
 */
export async function suggestMissingSymbolsAction(
  _prev: SuggestMissingState,
  _formData: FormData,
): Promise<SuggestMissingState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Não tens permissão para isto." };
  if (!tickerSuggestAvailable()) {
    return { error: "A sugestão assistida não está configurada." };
  }

  const assets = await getRepository().listAssets(ctx.space.id).catch(() => []);
  const semSimbolo = assets.filter(
    (a) => a.kind === "investimento" && !normalizeSymbol(String(a.symbol ?? "")),
  );
  if (semSimbolo.length === 0) {
    return { ok: true, message: "Todos os investimentos já têm símbolo." };
  }

  const alvo = semSimbolo.slice(0, MAX_SUGESTOES);
  const proposals: SymbolProposal[] = [];
  const semProposta: { assetName: string; problem: string }[] = [];

  for (let i = 0; i < alvo.length; i += LOTE) {
    const lote = alvo.slice(i, i + LOTE);
    const rs = await Promise.all(
      lote.map((a) =>
        // A praça vem do ficheiro importado: é um facto, e poupa ao modelo o
        // palpite onde ele mais erra.
        suggestTicker(a.name, a.exchange)
          .then((r) => ({ a, r }))
          .catch(() => ({ a, r: null })),
      ),
    );
    for (const { a, r } of rs) {
      const s = r?.suggestion;
      if (s) {
        proposals.push({
          assetId: a.id,
          assetName: a.name,
          symbol: s.symbol,
          bolsa: s.bolsa,
          moeda: s.currencyConfirmada || s.moeda,
          porque: s.porque,
          lastDate: s.lastDate,
        });
      } else {
        semProposta.push({ assetName: a.name, problem: r?.problem ?? "Não consegui sugerir." });
      }
    }
  }

  return {
    ok: true,
    proposals,
    semProposta,
    // Diz sempre o que ficou de fora. Um resultado que só mostra os acertos
    // lê-se como "está tudo tratado", e não está.
    message:
      semSimbolo.length > alvo.length
        ? `${proposals.length} de ${alvo.length} propostos. Ficaram ${semSimbolo.length - alvo.length} para uma próxima vez.`
        : `${proposals.length} de ${alvo.length} propostos.`,
  };
}

/**
 * Aplica os símbolos que alguém confirmou, e vai buscar as cotações.
 *
 * Só entra o que vem marcado, e cada id é confrontado com os ativos do ambiente
 * antes de tocar em nada: um id vindo do formulário não é prova de nada.
 */
export async function applySymbolsAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Não tens permissão para isto." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };

  const escolhidos = formData.getAll("apply").map((v) => String(v));
  if (escolhidos.length === 0) return { error: "Não escolheste nenhum." };

  const assets = await getRepository().listAssets(ctx.space.id).catch(() => []);
  const validos = new Set(assets.map((a) => a.id));

  let aplicados = 0;
  for (const par of escolhidos) {
    // "assetId:simbolo", que é como a caixa o traz.
    const sep = par.indexOf(":");
    if (sep <= 0) continue;
    const id = par.slice(0, sep);
    const symbol = normalizeSymbol(par.slice(sep + 1));
    if (!symbol || !validos.has(id)) continue;
    await getRepository().updateAsset(id, ctx.space.id, { symbol });
    await refreshAssetPrice(id, ctx.space.id, symbol).catch(() => null);
    // A ficha do investimento é outra rota. Sem isto, quem grava o símbolo a
    // partir de lá fica a olhar para o mesmo "sem cotação" que o levou a pedir
    // a sugestão — e conclui, com razão, que o botão não fez nada.
    revalidatePath(`/patrimonio/ativos/${id}`);
    aplicados += 1;
  }

  revalidatePath("/patrimonio");
  if (aplicados === 0) return { error: "Nenhum símbolo era válido." };
  return { ok: true, message: `${quantos(aplicados, "símbolo aplicado", "símbolos aplicados")}, com a cotação buscada.` };
}

/**
 * Vai buscar a cotação de **todos** os investimentos com símbolo.
 *
 * Com uma posição, o botão de cada linha chega. Com dezenas, não: ninguém carrega
 * cinquenta vezes. E como as cotações são uma cache partilhada, buscar tudo de
 * uma vez é mais barato do que uma a uma — os símbolos repetidos pagam-se uma só.
 *
 * Diz sempre o que aconteceu a cada uma, incluindo as que não deram. Um botão que
 * responde "feito" quando metade falhou é pior do que não ter botão nenhum.
 */
export async function refreshAllQuotesAction(
  _prev: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") {
    return { error: "Não tens permissão para isto." };
  }
  // Ir buscar cotações a uma fonte externa custa dinheiro e tempo. Num ambiente
  // que ninguém abre há três meses, custa por nada.
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };

  const freshness = await refreshStalePrices(ctx.space.id, { force: true }).catch(() => null);
  if (!freshness) return { error: "Não consegui atualizar os preços." };
  if (freshness.length === 0) {
    return { ok: true, message: "Não há investimentos com símbolo para atualizar." };
  }

  revalidatePath("/patrimonio");

  const novos = freshness.filter((f) => f.refreshed);
  const falhados = freshness.filter((f) => f.problem);
  const partes: string[] = [];

  if (novos.length > 0) {
    partes.push(quantos(novos.length, "preço atualizado", "preços atualizados"));
  }
  // "Já estava em dia" não é falha: é o caso normal fora de horas de bolsa.
  const iguais = freshness.length - novos.length - falhados.length;
  if (iguais > 0) partes.push(`${iguais} já estava(m) em dia`);

  if (falhados.length > 0) {
    // Nomear os que falharam, e porquê: é a diferença entre poder corrigir o
    // símbolo e ficar a olhar para um número que não muda.
    const detalhe = falhados
      .slice(0, 3)
      .map((f) => `${f.symbol}: ${f.problem}`)
      .join("; ");
    const resto = falhados.length > 3 ? ` (e mais ${falhados.length - 3})` : "";
    return {
      ok: novos.length > 0,
      message: partes.length > 0 ? `${partes.join(", ")}.` : undefined,
      error: `${detalhe}${resto}`,
    };
  }

  return { ok: true, message: `${partes.join(", ")}.` };
}
