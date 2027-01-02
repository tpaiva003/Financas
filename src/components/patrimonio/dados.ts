import { redirect } from "next/navigation";
import { getSpaceContext } from "@/lib/space";
import { getRepository, type Asset } from "@/lib/data";
import { lerAtivos, lerMovimentos, lerSplits } from "@/lib/data/leituras";
import {
  hojeEmPortugal,
  ASSET_KIND_LABELS,
  buildNetWorth,
  buildPosition,
  movimentosImplausiveis,
  liquidoPorBem,
  aplicarSplits,
  detetarSplits,
  derivePosition,
  summariseRates,
  type AssetKind,
  type AssetView,
  type Trade,
  duplicadosDeAtivos,
  datasAProximar,
  resumoDoTipo,
  contaNoFoco,
  focoValido,
  type FocoId,
} from "@/lib/domain";
import type { AnexoView } from "@/components/AssetAttachments";
import { creditContractExtractAvailable, tickerSuggestAvailable } from "@/lib/services/ia-disponivel";
import { estimarValoresDeImoveis } from "@/lib/services/imovel-service";
import { lerFrescura } from "@/lib/services/quotes-service";

export type PatrimonioView = "resumo" | "ativos" | "dividas" | "fire";

/** Tudo o que as quatro vistas do património precisam, lido e já calculado. */
export async function lerPatrimonio(view: PatrimonioView, focoBruto?: string) {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") redirect("/despesas");

  const repo = getRepository();

  /**
   * O que cada vista precisa mesmo de ler.
   *
   * **São quatro perguntas diferentes servidas pelo mesmo componente**, e até
   * aqui as quatro pagavam o custo das quatro: a vista das dívidas ia à rede
   * buscar cotações de investimentos que não mostra, e todas liam as despesas
   * todas do ambiente para calcular uma média que só o FIRE usa. Numa casa com
   * milhares de despesas, isso é a leitura mais cara da página — feita três em
   * cada quatro vezes por nada.
   */
  /**
   * **A ida à rede** é o que se salta nas dívidas: essa vista não mostra o preço
   * de investimento nenhum, e era a espera mais cara de todas.
   *
   * Os movimentos e os desdobramentos continuam a ler-se em todas as vistas, de
   * propósito. Saltá-los nas dívidas poupava uma consulta que agora já corre em
   * paralelo com as outras, e em troca fazia as quantidades de cada
   * investimento passarem a depender da vista — que é o género de subtileza que
   * um dia dá dois ecrãs a discordar sobre a mesma posição. Não vale a troca.
   */
  const precisaDeCotacoes = view !== "dividas";
  const precisaDeAnexos = view === "ativos" || view === "dividas";
  const precisaDeDespesas = view === "fire";

  // A frescura dos preços LÊ-SE, não se põe em dia aqui: quem escreve é o
  // cron (noite e manhã) e o botão «Atualizar preços». O refreshStalePrices
  // fazia fetches de câmbio e uma escrita por ativo no meio do GET — com o
  // utilizador à espera — e no pior caso somava segundos por símbolo
  // desconhecido. A página mostra o que está guardado e a data de cada fecho.
  const freshness = precisaDeCotacoes
    ? await lerFrescura(ctx.space.id).catch(() => [])
    : [];
  const quoteDateOf = new Map(freshness.map((f) => [f.assetId, f.quoteDate]));
  const quoteProblemOf = new Map(freshness.map((f) => [f.assetId, f.problem]));

  /**
   * As leituras independentes vão todas juntas.
   *
   * Eram cinco viagens à base de dados em fila indiana, cada uma à espera da
   * anterior sem precisar dela para nada. Nenhuma destas depende do resultado de
   * outra, por isso o tempo da página passa a ser o da mais lenta em vez da
   * soma de todas.
   *
   * A tabela dos bens pode não existir se a migração 0013 ainda não correu — daí
   * o `catch` em cada uma, e não um à volta do conjunto: uma falhar não pode
   * apagar as outras do ecrã.
   */
  const [stored, trades, splits, anexosTodos, expenses] = await Promise.all([
    // Leituras memoizadas por pedido: a comparação com os índices, atrás do
    // Suspense, volta a pedir estas três — e recebe estas respostas em vez de
    // pagar três leituras completas outra vez. (Já nada escreve preços no
    // render: quem os põe em dia é o cron e o botão.)
    lerAtivos(ctx.space.id).catch(() => [] as Asset[]),
    lerMovimentos(ctx.space.id).catch(() => []),
    lerSplits(ctx.space.id).catch(() => []),
    /**
     * Os documentos de todos os bens, numa leitura só.
     *
     * **A distinção entre "não há" e "não consegui ler" é o ponto todo.** Uma
     * leitura falhada devolvida como lista vazia diria a quem tem a escritura
     * anexada que ela desapareceu — o mesmo modo de falha que apagou o
     * património inteiro do ecrã quando a ordenação foi para o SQL antes da
     * migração. Por isso o erro vira `null` e desce assim até à linha, que o diz
     * por palavras.
     *
     * Só os `pronto`: um anexo que ficou a meio do envio não é um ficheiro. E
     * quando a vista não mostra fichas de bens, também é `null` — ninguém
     * pergunta por eles, e uma lista vazia aqui seria uma resposta a uma
     * pergunta que não foi feita.
     */
    precisaDeAnexos
      ? repo
          .listAssetAttachments(ctx.space.id)
          .then((rows) => rows.filter((x) => x.status === "pronto"))
          .catch(() => null)
      : Promise.resolve(null),
    // Só o FIRE usa isto, e é a leitura que mais cresce com o tempo.
    precisaDeDespesas
      ? repo
          .listExpenses({ spaceId: ctx.space.id, viewerId: ctx.viewerMemberId })
          .catch(() => [])
      : Promise.resolve([]),
  ]);
  /**
   * Os desdobramentos, aplicados antes de qualquer conta.
   *
   * Tem de ser aqui e não só na ficha de cada investimento: se a ficha
   * contasse com o desdobramento e esta lista não, os dois ecrãs mostravam
   * quantidades diferentes para a mesma posição — e quem visse os dois
   * concluía, com razão, que um deles está avariado.
   *
   * O dinheiro não muda com isto. Só as unidades e o custo por unidade.
   */
  const splitsPorBem = new Map<string, typeof splits>();
  for (const sp of splits) {
    splitsPorBem.set(sp.assetId, [...(splitsPorBem.get(sp.assetId) ?? []), sp]);
  }
  const tradesByAsset = new Map<string, Trade[]>();
  for (const t of trades) {
    tradesByAsset.set(t.assetId, [...(tradesByAsset.get(t.assetId) ?? []), t as Trade]);
  }
  for (const [assetId, lista] of tradesByAsset) {
    const doBem = splitsPorBem.get(assetId);
    if (doBem && doBem.length > 0) tradesByAsset.set(assetId, aplicarSplits(lista, doBem));
  }

  const anexosPorBem = new Map<string, AnexoView[]>();
  for (const x of anexosTodos ?? []) {
    anexosPorBem.set(x.assetId, [
      ...(anexosPorBem.get(x.assetId) ?? []),
      { id: x.id, fileName: x.fileName, sizeBytes: x.sizeBytes, createdAt: x.createdAt ?? null },
    ]);
  }
  const anexosDe = (id: string): AnexoView[] | null =>
    anexosTodos === null ? null : (anexosPorBem.get(id) ?? []);
  /**
   * O valor dos imóveis segue o índice da zona desde a escritura.
   *
   * **Um valor escrito à mão ganha sempre**: quem conhece a casa sabe mais do
   * que a mediana do concelho. A conta só entra onde o campo ficou vazio — que
   * é o caso normal, porque num imóvel o valor de hoje é uma coisa que ninguém
   * tem, ao contrário do que custou.
   */
  const hoje0 = hojeEmPortugal();
  const valorDeImovel = await estimarValoresDeImoveis(stored, hoje0).catch(() => new Map());

  const assets = stored.map((a) => {
    const d = derivePosition(a, tradesByAsset.get(a.id) ?? []);
    const base = d.derived ? { ...a, quantity: d.quantity, unitCostCents: d.unitCostCents, custoTotalCents: d.position?.costCents } : a;
    const estimado = valorDeImovel.get(a.id);
    if (estimado && (a.valueCents ?? null) === null) {
      return { ...base, valueCents: estimado.valueCents };
    }
    return base;
  });
  const net = buildNetWorth(assets);

  /**
   * O foco do resumo: tudo, ou só uma parte do património.
   *
   * **O `net` de cima fica intocado de propósito.** É ele que vai à fotografia
   * do dia e é ele que as outras vistas usam. Gravar no histórico o líquido de
   * uma vista filtrada seria escrever no passado que naquele dia a pessoa não
   * tinha casa — e o histórico não se corrige depois, porque um saldo não se
   * reconstrói. O foco vive só no que se desenha.
   *
   * As dívidas seguem os `kinds` de cada foco: em "Investimentos" o crédito à
   * habitação não entra, porque não há ali nada que ele financie.
   */
  const foco: FocoId = view === "resumo" ? focoValido(focoBruto) : "tudo";
  const netFoco =
    foco === "tudo" ? net : buildNetWorth(assets.filter((a) => contaNoFoco(a.kind, foco)));

  // Gasto anual sugerido para o FIRE: a partir das despesas reais do ambiente,
  // média dos meses com movimento, para não contar meses vazios como zero. A
  // lista vem vazia nas vistas que não são o FIRE — ver `precisaDeDespesas`.
  const byMonth = new Map<string, number>();
  for (const e of expenses) {
    if (e.status !== "confirmed" || e.deletedAt) continue;
    const ym = e.transactionDate.slice(0, 7);
    byMonth.set(ym, (byMonth.get(ym) ?? 0) + e.amountCents);
  }
  const monthlyAverage =
    byMonth.size > 0
      ? Math.round([...byMonth.values()].reduce((a, b) => a + b, 0) / byMonth.size)
      : 0;

  // Dívidas e ativos vivem na mesma tabela, separam-se aqui pela vista.
  const kindsToShow = (Object.keys(ASSET_KIND_LABELS) as AssetKind[]).filter((k) =>
    view === "dividas" ? k === "divida" : k !== "divida",
  );
  const byKind = new Map<AssetKind, AssetView[]>();
  for (const a of net.assets) {
    byKind.set(a.kind, [...(byKind.get(a.kind) ?? []), a]);
  }

  const shown = net.assets.filter((a) => kindsToShow.includes(a.kind));
  /**
   * O resumo de cada tipo, para o cabeçalho do grupo.
   *
   * Sai da mesma vista que a lista desenha (`net.assets`), e não de uma segunda
   * contagem: dois números da mesma coisa calculados por caminhos diferentes
   * acabam sempre por discordar num dia qualquer, e quem os vir tem razão em
   * desconfiar dos dois.
   */
  const resumoDe = (kind: AssetKind) =>
    resumoDoTipo(
      kind,
      shown.map((a) => ({
        kind: a.kind,
        currentValueCents: a.currentValueCents,
        quantity: a.quantity ?? null,
        unitCostCents: a.unitCostCents ?? null,
        missingPrice: a.missingPrice,
      })),
    );
  // Para se poder dizer quem tem a outra parte de um bem comprado a meias. Só
  // nome e id: o campo não precisa de mais nada de ninguém.
  const memberOptions = ctx.members.map((m) => ({ id: m.id, name: m.name }));
  /**
   * Investimentos sem símbolo, separados entre os que ainda contam e os que já
   * não contam.
   *
   * Um dizia "11 sem símbolo" e a grelha por baixo mostrava dois, porque nove
   * eram posições já fechadas que a grelha esconde. Os dois números estavam
   * certos e juntos mentiam. E a distinção não é só de contagem: pôr o símbolo
   * numa posição fechada não muda rigorosamente nada — não há unidades para
   * valorizar — por isso o número que interessa é o das abertas.
   */
  const semSimboloTodos = net.assets.filter((a) => a.kind === "investimento" && !stored.find((s) => s.id === a.id)?.symbol);
  const semSimbolo = semSimboloTodos.filter((a) => (a.quantity ?? 0) > 0).length;
  const semSimboloFechados = semSimboloTodos.length - semSimbolo;
  /**
   * As gralhas dos investimentos, num sítio só.
   *
   * **Porque é que isto tem de estar aqui e não só na ficha de cada um.** Uma
   * carteira importada tem cinquenta produtos. Um movimento com o separador
   * decimal trocado inflaciona o investido de toda a gente — foi assim que o
   * chat foi anunciar "1,4 milhões investidos" — e um ativo com mais vendas do
   * que compras aparece como posição fechada, escondido pelo filtro, sem
   * ninguém perceber porque é que a NVIDIA desapareceu. Nos dois casos o dono
   * do problema tinha de o adivinhar e depois abrir cinquenta fichas para o
   * encontrar.
   */
  const tradesRegistados = new Map<string, Trade[]>();
  for (const t of trades) {
    tradesRegistados.set(t.assetId, [...(tradesRegistados.get(t.assetId) ?? []), t as Trade]);
  }
  const gralhas = stored
    .filter((a) => a.kind === "investimento")
    .map((a) => {
      const movs = (tradesByAsset.get(a.id) ?? []) as Trade[];
      if (movs.length === 0) return null;
      const posicao = buildPosition(movs);
      const implausiveis = movimentosImplausiveis(movs, a.unitPriceCents ?? null);
      // Os desdobramentos por confirmar entram na mesma lista: são a outra
      // razão por que um investimento aparece com números impossíveis, e quem
      // está a olhar para a carteira quer é a lista do que há para tratar.
      const porConfirmar = detetarSplits((tradesRegistados.get(a.id) ?? []) as Trade[]);
      if (implausiveis.length === 0 && !posicao.oversold && porConfirmar.length === 0) return null;
      return {
        id: a.id,
        nome: a.name,
        implausiveis,
        oversold: posicao.oversold,
        porConfirmar: porConfirmar.length,
      };
    })
    .filter((g): g is NonNullable<typeof g> => g !== null);

  /**
   * O líquido de cada bem que tenha crédito ligado.
   *
   * A quota já está aplicada nos dois lados — `net.assets` traz o valor com a
   * fatia deste ambiente — por isso subtrair um do outro mantém a proporção.
   * Voltar a aplicá-la aqui dava metade de metade, que é o engano que esta app
   * já cometeu uma vez com as quotas.
   */
  const liquidos = liquidoPorBem(
    net.assets
      .filter((a) => a.kind !== "divida")
      .map((a) => ({ id: a.id, name: a.name, valueCents: a.currentValueCents })),
    net.assets
      .filter((a) => a.kind === "divida")
      .map((a) => ({
        id: a.id,
        name: a.name,
        balanceCents: a.currentValueCents,
        financesAssetId: stored.find((s) => s.id === a.id)?.financesAssetId ?? null,
      })),
  );
  /** Bens que um crédito pode financiar. As dívidas não financiam dívidas. */
  const bensFinanciaveis = stored
    .filter((a) => a.kind !== "divida" && a.kind !== "investimento")
    .map((a) => ({ id: a.id, name: a.name }));

  const semMarca = stored.filter((a) => a.kind === "investimento" && !a.logoDomain).length;

  /**
   * Dois registos do mesmo investimento, vindos de importações com nomes
   * diferentes. Só pelo símbolo — parecença de nomes é um palpite sobre
   * dinheiro de alguém. Ver `domain/duplicados.ts`.
   */
  const duplicados = duplicadosDeAtivos(
    stored.filter((a) => a.kind === "investimento"),
    new Map(stored.map((a) => [a.id, (tradesByAsset.get(a.id) ?? []).length])),
  );

  /**
   * Resultados e dividendos a caminho, das posições que estão em carteira.
   *
   * Lê-se do que está gravado e nunca vai à fonte aqui: uma chamada externa por
   * investimento ao desenhar a página punha dezenas de pedidos numa função com
   * tempo limitado. Quem quiser pôr em dia carrega no botão.
   */
  const investimentosEmCarteira = stored.filter(
    (a) => a.kind === "investimento" && (a.quantity ?? 0) > 0,
  );
  const datasProximas = datasAProximar(
    investimentosEmCarteira.map((a) => ({
      id: a.id,
      name: a.name,
      symbol: a.symbol,
      emCarteira: true,
      nextEarningsDate: a.nextEarningsDate,
      exDividendDate: a.exDividendDate,
      dividendDate: a.dividendDate,
    })),
    hojeEmPortugal(),
  );
  const datasPorConsultar = investimentosEmCarteira.filter(
    (a) => a.symbol && !a.marketDatesAt,
  ).length;
  const podeSugerir = tickerSuggestAvailable();
  const podeLerContrato = creditContractExtractAvailable();
  const today = hojeEmPortugal();
  const rates = summariseRates(assets, today);
  /**
   * Os juros seguem o foco no resumo.
   *
   * Deixá-los fora do filtro punha "Pagas 4 200 € de juros" por baixo de um
   * total de investimentos que não tem dívida nenhuma lá dentro — e a leitura
   * óbvia seria que os juros saem daquele número.
   */
  const ratesFoco =
    foco === "tudo" ? rates : summariseRates(assets.filter((a) => contaNoFoco(a.kind, foco)), today);

  return {
    ctx,
    stored,
    trades,
    splits,
    tradesByAsset,
    quoteDateOf,
    quoteProblemOf,
    anexosDe,
    net,
    foco,
    netFoco,
    monthlyAverage,
    kindsToShow,
    byKind,
    shown,
    resumoDe,
    memberOptions,
    semSimbolo,
    semSimboloFechados,
    gralhas,
    liquidos,
    bensFinanciaveis,
    semMarca,
    duplicados,
    investimentosEmCarteira,
    datasProximas,
    datasPorConsultar,
    podeSugerir,
    podeLerContrato,
    today,
    rates,
    ratesFoco,
  };
}

export type DadosDoPatrimonio = Awaited<ReturnType<typeof lerPatrimonio>>;
export type Gralha = DadosDoPatrimonio["gralhas"][number];
