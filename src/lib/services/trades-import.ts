/**
 * Gravar os movimentos de corretora que a pré-visualização aprovou.
 *
 * A leitura do ficheiro, a deteção das colunas e o agrupamento vivem no
 * `broker-import.ts`, que é o caminho por onde a app passa. Este ficheiro tinha
 * uma segunda cópia de tudo isso — um `buildTradesPreview` que já ninguém
 * chamava desde que os dois separadores ("Movimentos" e "Posições") deram lugar
 * a um só. Ficaram ~250 linhas de lógica de dedup e de templates paralela à que
 * está em produção, prontas a divergir dela e a atrair correções que nunca
 * chegariam a correr. Foi removida, e com ela o `holdings-import.ts` inteiro.
 *
 * Os ativos nascem dos movimentos: um produto que ainda não existe no património
 * é criado, um que já existe recebe os movimentos novos. Assim importar duas
 * vezes o mesmo produto não cria dois ativos com o mesmo nome.
 */

import { getRepository } from "@/lib/data";
import { EscritaIncertaError } from "@/lib/data/repository";
import { emBlocos, LINHAS_POR_BLOCO } from "@/lib/import/blocos";
import type { TradeRow } from "@/lib/import/trades";
import { assinatura, isForeign, movimentosNovos, toEurCents } from "@/lib/domain";
import type { MovimentoComparavel } from "@/lib/domain";

export interface CommitTradesInput {
  spaceId: string;
  userId: string;
  groups: {
    name: string;
    existingAssetId: string | null;
    trades: TradeRow[];
    /** Ver `TradeGroup.jaDescontados`: já contaram, não contam outra vez. */
    jaDescontados?: string[];
  }[];
}

export interface CommitTradesResult {
  assetsCreated: number;
  tradesImported: number;
  skippedNoFx: number;
  /** Linhas do ficheiro que já estavam registadas e não voltaram a entrar. */
  jaRegistados: number;
  /** Movimentos novos que não entraram porque a importação parou. */
  faltam: number;
  /** Do bloco em que a ligação caiu sem se conseguir saber se entrou. */
  porConfirmar: number;
  falhou: boolean;
}

type Convertido = MovimentoComparavel & { t: TradeRow; raw: number };
/** Um movimento que já lá está, ou que um grupo anterior vai gravar (sem id). */
type Existente = MovimentoComparavel & { id?: string };

/** O nome com que o ativo fica gravado, que é por onde se volta a encontrar. */
const nomeDoAtivo = (nome: string) => nome.slice(0, 120);
const chaveDoNome = (nome: string) => nomeDoAtivo(nome).trim().toLowerCase();

/**
 * Quantos ativos é que esta importação vai criar.
 *
 * Tem de dizer o mesmo que a gravação faz: um produto sem ativo cria um, uma vez
 * por nome; uma posição cria um por linha se o nome não existir.
 */
export function ativosPorCriar(
  existentes: readonly { name: string }[],
  groups: CommitTradesInput["groups"],
  holdings: readonly { name: string; quantity: number }[],
): number {
  const nomes = new Set(existentes.map((a) => chaveDoNome(a.name)));
  let novos = 0;
  for (const g of groups) {
    const nome = chaveDoNome(g.name);
    if (g.trades.length === 0 || g.existingAssetId || nomes.has(nome)) continue;
    nomes.add(nome);
    novos += 1;
  }
  return novos + holdings.filter((h) => h.quantity && !nomes.has(chaveDoNome(h.name))).length;
}

export async function commitTradesImport(input: CommitTradesInput): Promise<CommitTradesResult> {
  const repo = getRepository();
  const r: CommitTradesResult = {
    assetsCreated: 0,
    tradesImported: 0,
    skippedNoFx: 0,
    jaRegistados: 0,
    faltam: 0,
    porConfirmar: 0,
    falhou: false,
  };

  const grupos = input.groups
    .filter((g) => g.trades.length > 0)
    .map((g) => ({ ...g, convertidos: converter(g.trades, r) }));
  r.faltam = grupos.reduce((n, g) => n + g.convertidos.length, 0);

  /**
   * O que já lá está, lido antes de gravar seja o que for.
   *
   * **Um ativo sem id procura-se pelo nome**, porque pode ter nascido depois da
   * pré-visualização: é o que acontece ao repetir uma importação que parou a
   * meio, e sem isto a repetição criava o mesmo ativo outra vez, com os mesmos
   * movimentos lá dentro.
   *
   * Uma leitura falhada conta como "não sei o que lá está", e nesse caso não se
   * importa nada: duplicar a carteira de alguém é muito pior do que pedir para
   * tentar outra vez.
   */
  const idPorNome = new Map<string, string>();
  const existentes = new Map<string, Existente[]>();
  try {
    if (grupos.some((g) => !g.existingAssetId)) {
      for (const a of await repo.listAssets(input.spaceId)) idPorNome.set(chaveDoNome(a.name), a.id);
    }
    if (grupos.some((g) => g.existingAssetId || idPorNome.has(chaveDoNome(g.name)))) {
      for (const x of await repo.listAssetTrades(input.spaceId)) {
        const lista = existentes.get(x.assetId) ?? [];
        lista.push({
          id: x.id,
          date: x.date,
          kind: x.kind,
          quantity: x.quantity ?? null,
          amountCents: x.amountCents,
        });
        existentes.set(x.assetId, lista);
      }
    }
  } catch {
    return { ...r, falhou: true };
  }

  /**
   * O que deste ficheiro ainda não está registado, decidido para todos os
   * grupos antes da primeira escrita: é o que permite dizer quantos faltam sem
   * contar os que nunca iam entrar.
   *
   * Dois grupos podem ir para o mesmo ativo (dois ficheiros com o mesmo
   * produto), e o segundo tem de ver o que o primeiro vai gravar.
   */
  const planos = grupos.map((g) => {
    const destino =
      g.existingAssetId ?? idPorNome.get(chaveDoNome(g.name)) ?? `novo:${chaveDoNome(g.name)}`;
    const jaLa = existentes.get(destino) ?? [];
    const descontados = new Set(g.jaDescontados ?? []);
    const { novos, repetidos } = movimentosNovos(
      jaLa.filter((e) => !e.id || !descontados.has(e.id)),
      g.convertidos,
    );
    existentes.set(destino, [...jaLa, ...novos]);
    r.jaRegistados += repetidos;
    r.faltam -= repetidos;
    return { g, destino, novos };
  });

  const criados = new Map<string, string>();
  for (const { g, destino, novos } of planos) {
    // As parcelas iguais ficam juntas e vão no mesmo bloco: se a importação
    // parar, uma ordem executada em várias entrou toda ou não entrou.
    const porAssinatura = [...novos].sort((a, b) => {
      const [x, y] = [assinatura(a), assinatura(b)];
      return x < y ? -1 : x > y ? 1 : 0;
    });
    let emCurso = 0;
    try {
      let assetId = destino.startsWith("novo:") ? criados.get(destino) : destino;
      if (!assetId) {
        const created = await repo.createAsset({
          spaceId: input.spaceId,
          name: nomeDoAtivo(g.name),
          kind: "investimento",
          // A posição sai dos movimentos, não é escrita aqui.
          quantity: null,
          unitCostCents: null,
          unitPriceCents: null,
          valueCents: null,
          purchasedAt: null,
          notes: null,
          // A praça vem do ficheiro. É o que evita adivinhá-la pelo nome do
          // produto depois — e adivinhar mal é acertar no ticker de outra
          // empresa, que devolve um preço plausível todos os dias.
          exchange: g.trades.find((t) => t.exchange)?.exchange ?? null,
          createdBy: input.userId,
        });
        assetId = created.id;
        criados.set(destino, assetId);
        r.assetsCreated += 1;
      }

      for (const bloco of emBlocos(porAssinatura, LINHAS_POR_BLOCO, assinatura)) {
        emCurso = bloco.length;
        await repo.createAssetTrades(
          input.spaceId,
          bloco.map(({ t, amountCents, raw }) => ({
            assetId: assetId!,
            date: t.date,
            kind: t.kind,
            quantity: t.kind === "compra" || t.kind === "venda" ? t.quantity : null,
            unitPriceCents:
              t.quantity > 0 && (t.kind === "compra" || t.kind === "venda")
                ? Math.round(amountCents / t.quantity)
                : null,
            amountCents,
            currency: isForeign(t.currency) ? t.currency : null,
            originalAmountCents: isForeign(t.currency) ? raw : null,
            fxRate: isForeign(t.currency) ? t.fxRate : null,
            notes: null,
            createdBy: input.userId,
          })),
        );
        r.tradesImported += bloco.length;
        r.faltam -= bloco.length;
      }
    } catch (e) {
      r.falhou = true;
      if (e instanceof EscritaIncertaError) {
        r.porConfirmar = emCurso;
        r.faltam -= emCurso;
      }
      break;
    }
  }

  return r;
}

/**
 * Os movimentos em euros, prontos a comparar com o que está gravado.
 *
 * **A comparação é feita depois da conversão**, e tem de ser: o que está
 * gravado está em euros, e comparar dólares com euros não reconhecia nada —
 * reimportar duplicava tudo na mesma, que é o problema que o dedup existe para
 * resolver.
 */
function converter(trades: TradeRow[], r: CommitTradesResult): Convertido[] {
  const convertidos: Convertido[] = [];
  for (const t of trades) {
    const raw = t.amountCents ?? Math.round(t.quantity * (t.unitPriceCents ?? 0));
    if (raw <= 0) continue;
    let amountCents = raw;
    if (isForeign(t.currency)) {
      const eur = t.fxRate ? toEurCents(raw, t.fxRate) : null;
      if (eur === null || eur <= 0) {
        r.skippedNoFx += 1;
        continue;
      }
      amountCents = eur;
    }
    convertidos.push({
      t,
      raw,
      date: t.date,
      kind: t.kind,
      quantity: t.kind === "compra" || t.kind === "venda" ? t.quantity : null,
      amountCents,
    });
  }
  return convertidos;
}
