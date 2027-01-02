import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSpaceContext } from "@/lib/space";
import { getRepository } from "@/lib/data";
import { lerAtivos } from "@/lib/data/leituras";
import {
  hojeEmPortugal,
  ASSET_KIND_LABELS,
  buildPosition,
  buildPositionReturn,
  movimentosImplausiveis,
  ficaVazio,
  aplicarSplits,
  detetarSplits,
  ratioPorExtenso,
  formatCents,
  formatForeignCents,
  type AssetKind,
  type Trade,
} from "@/lib/domain";
import { TradeRow } from "@/components/TradeRow";
import { AssetAttachments } from "@/components/AssetAttachments";
import { SplitSugerido } from "@/components/SplitSugerido";
import { SplitManual } from "@/components/SplitManual";
import { AcoesDoInvestimento } from "@/components/patrimonio/AcoesDoInvestimento";
import { BuscarCotacao } from "@/components/patrimonio/BuscarCotacao";
import { DesfazerSplit } from "@/components/patrimonio/DesfazerSplit";
import { pctComSinal } from "@/components/patrimonio/formato";
import { Cabecalho } from "@/components/ui/Cabecalho";
import { Icone } from "@/components/ui/Icones";
import { ComoSeCalcula } from "@/components/ui/ComoSeCalcula";
import { quantos } from "@/lib/texto";
import { fetchAssetQuoteAction, updateAssetSymbolAction } from "@/app/(app)/actions/cotacoes";
import { updateAssetPriceAction } from "@/app/(app)/actions/patrimonio";
import { lerFrescura } from "@/lib/services/quotes-service";
import { getAssetTwr } from "@/lib/services/asset-twr";
import { tickerSuggestAvailable } from "@/lib/services/ticker-suggest";
import { SuggestSymbolButton } from "@/components/SuggestSymbolButton";

export const metadata = { title: "Investimento · Rachar" };
export const dynamic = "force-dynamic";

/**
 * Um investimento ao pormenor: o que se tem, como lá se chegou, e o que rendeu.
 *
 * É aqui que a carteira deixa de ser uma fotografia e passa a ter história. A
 * TIR só é possível porque os movimentos têm data: sem elas, um euro metido o
 * mês passado contaria como um euro metido há cinco anos.
 */
export default async function AtivoPage({ params }: { params: { id: string } }) {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") redirect("/despesas");

  const repo = getRepository();
  // A frescura LÊ-SE (quem escreve é o cron e o botão «Atualizar preços») —
  // ver o comentário em `components/patrimonio/dados.ts`.
  const freshness = await lerFrescura(ctx.space.id).catch(() => []);

  /**
   * As quatro leituras vão JUNTAS — eram quatro idas em fila indiana, nenhuma
   * a precisar da anterior. Os bens vêm pela leitura memoizada (depois da
   * atualização de preços, de propósito: traz os preços já escritos); os
   * movimentos, desdobramentos e anexos são deste ativo só, filtrados na
   * consulta.
   *
   * Sobre cada uma: os desdobramentos a `[]` quando a leitura falha é o
   * comportamento certo por uma vez (sem eles as contas ficam como antes da
   * funcionalidade existir); os anexos a `null` e nunca `[]`, porque "não
   * consegui ler" não pode dizer "não tens documentos" a quem tem lá a nota
   * de liquidação — e só entram os `pronto`.
   */
  const [assets, registados, splits, anexos] = await Promise.all([
    lerAtivos(ctx.space.id).catch(() => []),
    repo.listAssetTrades(ctx.space.id, params.id).catch(() => []),
    repo.listAssetSplits(ctx.space.id, params.id).catch(() => []),
    repo
      .listAssetAttachments(ctx.space.id, params.id)
      .then((rows) => rows.filter((a) => a.status === "pronto"))
      .catch(() => null),
  ]);
  const asset = assets.find((a) => a.id === params.id);
  if (!asset) notFound();
  const fresh = freshness.find((f) => f.assetId === asset.id);
  const quoteDate = fresh?.quoteDate ?? null;
  const quoteOriginal =
    fresh?.quoteCents !== null && fresh?.quoteCents !== undefined && fresh.quoteCurrency
      ? { cents: fresh.quoteCents, currency: fresh.quoteCurrency }
      : null;

  const today = hojeEmPortugal();

  // Um desdobramento não é um negócio: é uma mudança de unidade de medida.
  // Quantidades multiplicam, preços por unidade dividem, o dinheiro não se
  // mexe. Ver `domain/splits.ts`.
  const trades = aplicarSplits(registados as Trade[], splits);

  /**
   * Pares que têm a assinatura de um desdobramento por tratar.
   *
   * Procura-se nos movimentos **como foram registados**: depois de aplicados os
   * fatores, o par já não bate certo e a deteção deixaria de o ver.
   */
  const sugeridos = detetarSplits(registados as Trade[]);

  const position = buildPosition(trades as Trade[]);
  const hasTrades = trades.length > 0;
  // Sem movimentos, a posição é a que está escrita no ativo.
  const quantity = hasTrades ? position.quantity : (asset.quantity ?? 0);
  const ret = hasTrades ? buildPositionReturn(position, asset.unitPriceCents, today) : null;
  /** Quanto custou cada unidade, em média. Null quando não há por onde saber. */
  const custoUnCents = position.unitCostCents ?? asset.unitCostCents ?? null;

  /**
   * A outra pergunta: o investimento foi bom?
   *
   * A TIR ao lado responde a "quanto rendeu o MEU dinheiro" e move-se com o
   * timing dos reforços. Esta anula esse efeito e mede só o desempenho. Vão as
   * duas lado a lado de propósito: separadas, cada uma é meia verdade.
   */
  const twr =
    hasTrades && ret
      ? await getAssetTwr({
          symbol: asset.symbol,
          trades: trades as Trade[],
          currentValueCents: ret.currentValueCents,
          today,
        }).catch(() => null)
      : null;

  const fmtDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("pt-PT");

  // Movimentos cujo preço por unidade destoa do resto. Ver o bloco onde são
  // mostrados: é o rasto que a importação com o separador trocado deixou.
  const implausiveis = movimentosImplausiveis(trades as Trade[], asset.unitPriceCents);

  const unidades = String(quantity).replace(".", ",");
  const ganhoCents = ret?.totalGainCents ?? null;
  const sugestao = !asset.symbol && tickerSuggestAvailable();

  return (
    <div className="space-y-6">
      <Cabecalho
        voltar={
          <Link href="/patrimonio/ativos" className="inline-flex min-h-[2rem] items-center hover:text-fg">
            ← Ativos
          </Link>
        }
        titulo={asset.name}
        frase={
          <>
            {asset.symbol ? <span className="font-mono">{asset.symbol.toUpperCase()}</span> : ASSET_KIND_LABELS[asset.kind as AssetKind] ?? asset.kind}
            {asset.exchange ? ` · ${asset.exchange}` : ""}
            {hasTrades ? ` · ${quantos(registados.length, "movimento")}` : ""}
          </>
        }
        acoes={
          <AcoesDoInvestimento
            movimentos={registados.length}
            documentos={anexos?.length ?? 0}
            ativo={{
              id: asset.id,
              name: asset.name,
              kind: asset.kind,
              quantity: asset.quantity,
              unitCostCents: asset.unitCostCents,
              unitPriceCents: asset.unitPriceCents,
              valueCents: asset.valueCents,
              purchasedAt: asset.purchasedAt,
              notes: asset.notes,
              symbol: asset.symbol ?? null,
              financesAssetId: asset.financesAssetId ?? null,
              ownershipPct: asset.ownershipPct ?? null,
              coOwnerMemberId: asset.coOwnerMemberId ?? null,
            }}
          />
        }
      />

      {/*
        Movimentos com um preço por unidade fora de escala.
        Uma importação leu `493.975` como 493 975,00 € quando eram 493,98 €, e
        um total errado tem exactamente o mesmo aspecto de um total certo: só
        se descobre pelo absurdo, lá longe, no "investi 1,4 milhões". Fica aqui,
        antes dos números que estraga.
      */}
      {implausiveis.length > 0 ? (
        <div
          role="alert"
          className="space-y-2 rounded-inner bg-debt/10 px-4 py-3 text-sm text-fg-muted"
        >
          <p className="font-medium text-fg">
            {implausiveis.length === 1
              ? "Há um movimento com um valor pouco plausível."
              : `Há ${implausiveis.length} movimentos com valores pouco plausíveis.`}
          </p>
          <ul className="space-y-1">
            {implausiveis.map((m) => (
              <li key={m.tradeId}>
                <span className="font-mono text-fg">{fmtDate(m.date)}</span>: {m.porque}
              </li>
            ))}
          </ul>
          <p>
            Enquanto estiver assim, os números desta página e o total do património estão errados.
            Corrige-o no menu do movimento, em Editar.
          </p>
        </div>
      ) : null}

      {/*
        Desdobramentos por confirmar.

        A app reconhece a assinatura — venda e compra no mesmo dia, mesmo
        dinheiro, quantidades diferentes — mas não a aplica sozinha: a mesma
        assinatura serve a uma venda e uma recompra a sério feitas ao cêntimo, e
        transformá-la num desdobramento apagava uma mais-valia que alguém tem de
        declarar.
      */}
      {sugeridos.length > 0 ? (
        <div className="space-y-3">
          {sugeridos.map((sg) => (
            <SplitSugerido
              key={`${sg.vendaId}:${sg.compraId}`}
              assetId={asset.id}
              sugerido={sg}
            />
          ))}
        </div>
      ) : null}

      {position.oversold ? (
        <p role="alert" className="rounded-inner bg-debt/10 px-4 py-3 text-sm text-debt">
          Há vendas de mais unidades do que as que estavam registadas. Falta
          alguma compra, e enquanto faltar os números desta página não fecham.
        </p>
      ) : null}

      <section className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-end gap-x-10 gap-y-4">
          <div>
            <p className="eyebrow">Vale hoje</p>
            <p className="mt-1 font-display text-4xl font-semibold tracking-tightest tnum">
              <span className="dinheiro">{formatCents(ret ? ret.currentValueCents : Math.round(quantity * (asset.unitPriceCents ?? asset.unitCostCents ?? 0)))}</span>
            </p>
          </div>
          {ganhoCents !== null ? (
            <div>
              <p className="eyebrow">Ganho total</p>
              <p
                className={`mt-1 font-display text-2xl font-semibold tracking-tight tnum ${
                  ganhoCents >= 0 ? "text-credit" : "text-debt"
                }`}
              >
                {ganhoCents >= 0 ? "+" : ""}
                <span className="dinheiro">{formatCents(ganhoCents)}</span>
                {ret!.simpleReturnPct !== null
                  ? ` (${ret!.simpleReturnPct >= 0 ? "+" : ""}${Math.round(ret!.simpleReturnPct)}%)`
                  : ""}
              </p>
            </div>
          ) : ret ? (
            <p className="text-sm text-warn">Sem cotação, não se sabe quanto ganhou.</p>
          ) : null}
        </div>
        {/*
          Duas frases, uma por modo, e não uma frase com pedaços a acender e a
          apagar. As unidades têm de sair no modo privacidade — com a cotação,
          que é pública, elas dizem quanto lá está — e tirá-las do meio da frase
          deixava-a a começar por vírgula em metade dos casos. Os preços por
          unidade ficam à vista nas duas: sozinhos não reconstroem a posição.
        */}
        <p className="mt-2 text-sm text-fg-muted">
          <span className="so-aberto">
            {unidades} {quantity === 1 ? "unidade" : "unidades"}
            {custoUnCents !== null
              ? [", a um custo médio de ", <span key="c" className="preco-un">{formatCents(custoUnCents)}</span>]
              : ""}
            {asset.unitPriceCents
              ? [", hoje a ", <span key="p" className="preco-un">{formatCents(asset.unitPriceCents)}</span>]
              : ". Sem cotação, conta pelo que custou"}
            .
          </span>
          <span className="so-privado">
            {custoUnCents !== null
              ? ["Comprado a ", <span key="c" className="preco-un">{formatCents(custoUnCents)}</span>]
              : "Sem custo médio registado"}
            {asset.unitPriceCents
              ? [", hoje a ", <span key="p" className="preco-un">{formatCents(asset.unitPriceCents)}</span>]
              : ". Sem cotação, conta pelo que custou"}
            .
          </span>
        </p>

      </section>

      <div className="duas-colunas">
        <div className="space-y-5">
          {ret ? (
            <section className="card p-5 sm:p-6">
              <h2 className="mb-4 font-display text-lg font-semibold tracking-tight">O que rendeu</h2>

          {/*
            Um desdobramento registado pela corretora como venda + compra no
            mesmo dia contamina MAIS do que a rentabilidade: a "venda" entra
            como saída a sério e fabrica uma mais-valia realizada que nunca
            existiu, e a "compra" entra no investido como dinheiro que nunca
            saiu do banco. Recusar só a TWR e deixar estes dois números sem
            aviso seria tapar metade do problema.
          */}
          {twr?.problem?.includes("split") ? (
            <p
              role="alert"
              className="mb-5 rounded-inner bg-debt/10 px-4 py-3 text-sm text-fg-muted"
            >
              {twr.problem} Enquanto isso não estiver tratado, o{" "}
              <span className="text-fg">investido</span> e o{" "}
              <span className="text-fg">já realizado</span> aqui em baixo também
              estão inflacionados: as duas pernas do desdobramento contam como
              dinheiro que entrou e saiu, e nenhuma delas saiu do banco.
            </p>
          ) : null}
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <p className="eyebrow">Investido</p>
              <p className="mt-0.5 font-display text-2xl font-semibold tracking-tight tnum text-fg">
                <span className="dinheiro">{formatCents(position.investedCents)}</span>
              </p>
            </div>
            <div>
              <p className="eyebrow">O teu dinheiro rendeu</p>
              <p
                className={`mt-0.5 font-display text-2xl font-semibold tracking-tight tnum ${
                  ret.annualPct === null ? "text-fg-faint" : ret.annualPct >= 0 ? "text-credit" : "text-debt"
                }`}
              >
                {ret.annualPct === null
                  ? "por calcular"
                  : `${pctComSinal(ret.annualPct)} ao ano`}
              </p>
            </div>

            {/*
              A segunda pergunta. Separadas, cada uma destas taxas é meia
              verdade: a TIR mistura a escolha com o timing, e esta isola a
              escolha. Lado a lado, a diferença entre as duas é exatamente o
              que o timing dos reforços valeu.
            */}
            <div>
              <p className="eyebrow">O investimento rendeu</p>
              <p
                className={`mt-0.5 font-display text-2xl font-semibold tracking-tight tnum ${
                  !twr || twr.annualPct === null
                    ? "text-fg-faint"
                    : twr.annualPct >= 0
                      ? "text-credit"
                      : "text-debt"
                }`}
              >
                {!twr || twr.annualPct === null
                  ? "por calcular"
                  : `${pctComSinal(twr.annualPct)} ao ano`}
              </p>
              <p className="mt-0.5 text-[0.8125rem] leading-snug text-fg-muted">
                {twr?.problem
                  ? twr.problem
                  : twr && twr.totalPct !== null
                    ? `${pctComSinal(twr.totalPct)} desde ${fmtDate(twr.since!)}.`
                    : null}
              </p>
            </div>
            {position.dividendsCents > 0 || position.realizedGainCents !== 0 ? (
              <div>
                <p className="eyebrow">Já realizado</p>
                <p className="mt-0.5 font-display text-2xl font-semibold tracking-tight tnum text-fg">
                  <span className="dinheiro">{formatCents(position.realizedGainCents)}</span>
                  {position.dividendsCents > 0
                    ? [" (", <span key="d" className="dinheiro">{formatCents(position.dividendsCents)}</span>, " de dividendos)"]
                    : ""}
                </p>
              </div>
            ) : null}
          </div>
              <ComoSeCalcula className="mt-3">
                <p>
                  O teu dinheiro (TIR) conta com <strong className="font-medium text-fg">quando</strong> entrou
                  cada euro: um reforço do mês passado ainda não teve tempo de render um ano, e reforçar antes
                  de uma subida melhora-a.
                </p>
                <p>
                  O investimento (TWR) ignora quando puseste o dinheiro e mede só o que ele fez. A diferença
                  entre as duas é o que a escolha das datas valeu.
                </p>
              </ComoSeCalcula>
            </section>
          ) : null}

          <section className="card overflow-hidden">
            <div className="px-5 pb-2 pt-4">
              <h2 className="font-display text-lg font-semibold tracking-tight">Movimentos</h2>
              {asset.unitPriceCents && trades.length > 0 ? (
                <ComoSeCalcula titulo="O que é o número por baixo de cada valor">
                  <p>
                    É o que essa entrada valeu a pena até hoje, ao preço de agora. Não é mais-valia realizada
                    nem serve para o IRS: a posição aqui é a custo médio, e em Portugal a regra fiscal é FIFO.
                  </p>
                </ComoSeCalcula>
              ) : null}
            </div>
        {trades.length === 0 ? (
          <div className="border-t border-hair2 px-5 py-6">
            <p className="text-sm text-fg">Ainda não há movimentos.</p>
            <p className="mt-1 max-w-[60ch] text-sm text-fg-muted">
              A posição é a que escreveste à mão. Assim que registares o primeiro, a quantidade e o custo
              passam a sair daqui, e fica a saber-se o que o dinheiro rendeu ao ano.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-hair2 border-t border-hair2">
            {[...registados]
              .sort((a, b) => (a.date < b.date ? 1 : -1))
              .map((t) => (
                <TradeRow
                  key={t.id}
                  assetId={asset.id}
                  unitPriceCents={asset.unitPriceCents}
                  /* Só quando é mesmo o último e não há posição escrita à mão a
                     que voltar: o servidor confirma o mesmo antes de apagar. */
                  apagaOAtivo={registados.length === 1 && ficaVazio(asset, [])}
                  nomeDoAtivo={asset.name}
                  trade={{
                    id: t.id,
                    date: t.date,
                    kind: t.kind,
                    quantity: t.quantity ?? null,
                    amountCents: t.amountCents,
                    currency: t.currency ?? null,
                    originalAmountCents: t.originalAmountCents ?? null,
                    fxRate: t.fxRate ?? null,
                    notes: t.notes ?? null,
                  }}
                />
              ))}
          </ul>
        )}
          </section>
        </div>

        <div className="space-y-5">
          <section className="card p-5">
            <h2 className="font-display text-lg font-semibold tracking-tight">Cotação</h2>
            {asset.unitPriceCents ? (
              <p className="mt-2 font-mono text-xl tnum text-fg">
                <span className="preco-un">{formatCents(asset.unitPriceCents)}</span>
              </p>
            ) : (
              <p className="mt-2 text-sm text-warn">Sem preço atual. Conta pelo que custou.</p>
            )}
        {/* De quando é o preço. Um valor velho que se apresenta como atual é
            pior do que não ter valor: as contas que dependem dele ficam erradas
            sem dar sinal. */}
        {asset.unitPriceCents ? (
          <p className="mt-1 text-sm text-fg-muted">
            {quoteDate ? (
              <>
                Fecho de {new Date(`${quoteDate}T00:00:00Z`).toLocaleDateString("pt-PT")}
                {/* O fecho na moeda da bolsa: é o número que se confere contra
                    o telemóvel. A conta é em euros, a conferência não. */}
                {quoteOriginal
                  ? `, a ${formatForeignCents(quoteOriginal.cents, quoteOriginal.currency)}`
                  : ""}
                {quoteDate < today ? "" : ""}.
              </>
            ) : (
              "Preço escrito à mão. Indica o símbolo da bolsa para passar a atualizar-se sozinho."
            )}
          </p>
        ) : null}

            {!asset.symbol ? (
              <div className="mt-3 space-y-3">
                <p className="text-sm text-fg-muted">
                  Sem símbolo de bolsa, o preço é sempre escrito à mão e não se atualiza.
                </p>
                {sugestao ? <SuggestSymbolButton assetId={asset.id} /> : null}
              </div>
            ) : (
              <form action={fetchAssetQuoteAction} className="mt-3">
                <input type="hidden" name="id" value={asset.id} />
                <input type="hidden" name="symbol" value={asset.symbol} />
                <BuscarCotacao />
              </form>
            )}

            {/* Aberto só quando há alguma coisa por preencher. */}
            <details className="group/mudar mt-2" open={!asset.symbol && !sugestao}>
              <summary className="inline-flex min-h-[2.5rem] cursor-pointer list-none items-center gap-1 text-sm text-fg-muted hover:text-fg">
                <Icone nome="seta" tamanho={14} className="shrink-0 group-open/mudar:rotate-90" />
                Mudar o símbolo ou o preço
              </summary>
              <div className="space-y-4 pt-2">
          {/* O campo do símbolo vive AQUI, e não só no formulário completo
              noutra página. Quem está a olhar para "sem cotação" está no sítio
              onde o quer resolver, e mandá-lo a outro ecrã era dar uma
              instrução em vez de uma caixa de texto. */}
          <form action={updateAssetSymbolAction} className="flex min-w-0 max-w-full flex-wrap items-end gap-2">
            <input type="hidden" name="id" value={asset.id} />
            <div className="min-w-0 max-w-full">
              <label className="label" htmlFor="simbolo">Símbolo da bolsa</label>
              <input
                key={`s:${asset.id}:${asset.symbol ?? ""}`}
                id="simbolo"
                name="symbol"
                defaultValue={asset.symbol ?? ""}
                placeholder="edp.pt"
                autoCapitalize="none"
                spellCheck={false}
                className="input w-40 max-w-full font-mono"
              />
            </div>
            <button type="submit" className="btn-secondary">
              Gravar e buscar preço
            </button>
          </form>

        <p className="text-[0.8125rem] leading-relaxed text-fg-muted">
          O sufixo diz a praça: <span className="font-mono text-fg-muted">.pt</span> Lisboa,{" "}
          <span className="font-mono text-fg-muted">.us</span> Estados Unidos,{" "}
          <span className="font-mono text-fg-muted">.de</span> Xetra,{" "}
          <span className="font-mono text-fg-muted">.uk</span> Londres,{" "}
          <span className="font-mono text-fg-muted">.fr</span> Paris,{" "}
          <span className="font-mono text-fg-muted">.nl</span> Amesterdão. Sem
          sufixo, tenta-se primeiro os Estados Unidos.
        </p>

          {/* À mão continua a valer: nem tudo tem símbolo, e nem toda a gente
              quer depender de uma fonte externa para ver a sua carteira. */}
          <form action={updateAssetPriceAction} className="flex min-w-0 max-w-full flex-wrap items-end gap-2">
            <input type="hidden" name="id" value={asset.id} />
            <div className="min-w-0 max-w-full">
              <label className="label" htmlFor="preco">Preço atual por unidade</label>
              <input
                key={`p:${asset.id}:${asset.unitPriceCents ?? ""}`}
                id="preco"
                name="unitPrice"
                inputMode="decimal"
                defaultValue={
                  asset.unitPriceCents === null || asset.unitPriceCents === undefined
                    ? ""
                    : (asset.unitPriceCents / 100).toFixed(2).replace(".", ",")
                }
                placeholder="125,00"
                className="input w-36 max-w-full"
              />
            </div>
            <button type="submit" className="btn-secondary">Gravar</button>
          </form>

              </div>
            </details>
          </section>

          <section className="card p-5">
      <AssetAttachments
        assetId={asset.id}
        anexos={
          anexos === null
            ? null
            : anexos.map((a) => ({
                id: a.id,
                fileName: a.fileName,
                sizeBytes: a.sizeBytes,
                createdAt: a.createdAt ?? null,
              }))
        }
      />
          </section>

          {/* Os que já estão confirmados, e como se desfazem. */}
          {splits.length > 0 ? (
            <section className="card p-5">
              <h2 className="font-display text-lg font-semibold tracking-tight">Desdobramentos</h2>
              <ul className="mt-2 divide-y divide-hair2">
                {splits.map((sp) => (
                  <li key={sp.id} className="flex items-center justify-between gap-2 py-1 text-sm">
                    <span className="text-fg-muted">
                      <span className="font-mono text-fg">{ratioPorExtenso(sp.ratio)}</span> em {fmtDate(sp.date)}
                    </span>
                    <DesfazerSplit
                      id={sp.id}
                      assetId={asset.id}
                      descricao={`${ratioPorExtenso(sp.ratio)} de ${fmtDate(sp.date)}`}
                    />
                  </li>
                ))}
              </ul>
              <ComoSeCalcula titulo="O que isto muda">
                <p>
                  As unidades compradas antes desta data contam multiplicadas, e o custo de cada uma desce na
                  mesma medida. O dinheiro investido não muda. Os movimentos continuam a mostrar o que a
                  corretora registou.
                </p>
              </ComoSeCalcula>
            </section>
          ) : null}

          {/*
            A caixa de registar à mão fica junto dos desdobramentos, e aparece
            sempre num investimento com movimentos: a deteção precisa das duas
            pernas, e há corretoras que só exportam uma.
          */}
          {hasTrades ? <SplitManual assetId={asset.id} /> : null}
        </div>
      </div>
    </div>
  );
}
