import type { Asset } from "@/lib/data";
import {
  INDEXANTES,
  RATE_KIND_LABELS,
  annualInterestCents,
  assetTotalValueCents,
  buildCreditoPlano,
  buildLoan,
  compararComRegistado,
  estimatedPropertyCents,
  formatCents,
  formatMonths,
  ownershipShare,
  parseCreditTerms,
  payoffMonth,
  tipoDoCredito,
  type AssetView,
  type CreditoPlano,
  type LiquidoDoBem,
  type RateKind,
  type RatePeriod,
} from "@/lib/domain";
import type { AnexoView } from "@/components/AssetAttachments";
import type { BemDaLista } from "./LinhaDeBem";
import { diaPorExtenso, mesEAno, pct } from "./formato";

/**
 * O plano de um crédito com períodos de taxa.
 *
 * O que se procura primeiro é a prestação de hoje, e logo a seguir a pergunta
 * que a app existe para responder: **quanto vai passar a ser quando a taxa
 * mudar**. Por isso o degrau vem em cima, antes do resto — é a informação que
 * um crédito misto tem e um crédito de taxa única não.
 *
 * Quando não há plano, mostra-se a razão em vez de nada. "Falta o valor da
 * Euribor" resolve-se em dez segundos; um espaço em branco não se resolve.
 */
function CreditoResumo({
  plano,
  periodos,
}: {
  plano: CreditoPlano;
  periodos: RatePeriod[];
}) {
  if (plano.problem) {
    return (
      <p className="text-sm text-fg-muted">
        Crédito de taxa {tipoDoCredito(periodos) ?? "-"}, sem plano:{" "}
        <span className="text-fg">{plano.problem}</span>
      </p>
    );
  }

  const atual = plano.tramos[0]!;
  const sobe =
    plano.nextPaymentCents !== null && plano.nextPaymentCents > atual.monthlyPaymentCents;

  return (
    <div className="space-y-1.5 text-sm text-fg-muted">
      <p>
        <span className="tnum text-fg"><span className="dinheiro">{formatCents(atual.monthlyPaymentCents)}</span></span> por mês
        {" · "}
        <span className="tnum">{pct(atual.annualRatePct)}</span>
        {atual.origem.kind === "variavel" && atual.origem.indexante
          ? ` (${INDEXANTES[atual.origem.indexante]}${
              atual.origem.spreadPct ? ` + ${pct(atual.origem.spreadPct)}` : ""
            })`
          : " fixa"}
      </p>

      {/* O degrau. É a única coisa que um crédito misto sabe e um de taxa única
          não — e é por não a mostrar que a prestação antiga passava por eterna. */}
      {plano.nextPaymentCents !== null && plano.nextChangeOn ? (
        <p className="text-fg">
          Em {diaPorExtenso(plano.nextChangeOn)} passa a{" "}
          <span className="tnum"><span className="dinheiro">{formatCents(plano.nextPaymentCents)}</span></span> por mês,{" "}
          {sobe ? "mais" : "menos"}{" "}
          <span className="tnum">
            <span className="dinheiro">{formatCents(Math.abs(plano.nextPaymentCents - atual.monthlyPaymentCents))}</span>
          </span>
          .
        </p>
      ) : null}

      <p>
        Último pagamento em{" "}
        <span className="text-fg">
          {mesEAno(
            payoffMonth(
              atual.startsOn,
              plano.tramos.reduce((s, t) => s + t.months, 0),
            ),
          )}
        </span>
        {plano.totalInterestCents > 0 ? (
          <>
            {", com "}
            <span className="tnum text-fg"><span className="dinheiro">{formatCents(plano.totalInterestCents)}</span></span> de
            juros até lá
          </>
        ) : null}
        .
      </p>

      {/* Um plano que assenta na Euribor de hoje é um cenário. Deixar isto
          implícito era apresentar uma suposição como se fosse um facto. */}
      {plano.scenarioFrom ? (
        <p className="text-fg-muted">
          A partir de {diaPorExtenso(plano.scenarioFrom)} é um cenário: assenta no valor de hoje do
          indexante, que ninguém sabe qual será.
        </p>
      ) : null}
    </div>
  );
}

/**
 * Um bem ou uma dívida pronto para a lista: a linha e o painel, das mesmas contas.
 *
 * Os dois saem daqui juntos para a linha nunca dizer uma prestação e o painel
 * outra.
 */
export function prepararBem({
  asset: a,
  stored,
  today,
  liquido,
  anexos,
}: {
  asset: AssetView;
  stored: Asset | null;
  today: string;
  /** O líquido deste bem, quando tem crédito ligado. */
  liquido: LiquidoDoBem | null;
  /** `null` quer dizer "não consegui ler", nunca "não há nenhum". */
  anexos: AnexoView[] | null;
}): BemDaLista {
  const isDebt = a.kind === "divida";
  // A quota vem do que está gravado, não da vista: a vista já traz o valor com
  // a quota aplicada, e voltar a aplicá-la aqui contava metade de metade.
  const quota = ownershipShare(stored ?? {});
  const quotaLabel = pct(Math.round(quota * 1000) / 10);
  const rateLabel =
    a.rateKind === "fixa" || a.rateKind === "variavel"
      ? RATE_KIND_LABELS[a.rateKind as RateKind].toLowerCase()
      : null;

  /**
   * O imóvel ao preço da zona, quando há área e preço de referência.
   *
   * Aparece **ao lado** do valor registado e nunca por cima: a mediana do
   * concelho não sabe se a casa é num último andar com vista ou num rés do chão
   * para as traseiras. Compara-se com o valor TOTAL, não com a fatia deste
   * ambiente — a quota aplica-se igual aos dois lados e não muda a percentagem.
   */
  const zonaCents = estimatedPropertyCents({
    areaM2: stored?.areaM2,
    priceRefCents: stored?.priceRefCents,
  });
  const zona = compararComRegistado(zonaCents, assetTotalValueCents(a));

  /**
   * O crédito com períodos de taxa ganha ao cálculo de taxa única.
   *
   * Quando há períodos, é porque alguém escreveu que este crédito muda de taxa
   * numa data — e nesse caso mostrar a prestação de hoje até 2055 é dizer uma
   * coisa que se sabe falsa. Os dois nunca aparecem ao mesmo tempo: duas
   * prestações diferentes lado a lado não informam, confundem.
   */
  const terms = isDebt ? parseCreditTerms(stored?.creditTerms) : null;
  const credito = terms
    ? buildCreditoPlano({
        balanceCents: a.currentValueCents,
        startDate: today,
        maturityDate: stored?.maturityDate,
        periods: terms.periods,
        indexanteRates: terms.indexanteRates,
      })
    : null;

  // Só as dívidas têm plano de pagamento; os outros bens com taxa mostram
  // quanto rendem por ano, que é a mesma informação vista do outro lado.
  const plan =
    isDebt && !credito
      ? buildLoan({
          principalCents: a.currentValueCents,
          annualRatePct: a.interestRatePct,
          termMonths: a.termMonths,
          monthlyPaymentCents: a.monthlyPaymentCents,
        })
      : null;
  const yearlyInterest =
    !isDebt && a.interestRatePct
      ? annualInterestCents(a.currentValueCents, a.interestRatePct)
      : 0;

  const tramoAtual = credito && !credito.problem ? credito.tramos[0]! : null;
  const prestacaoCents = tramoAtual?.monthlyPaymentCents ?? plan?.monthlyPaymentCents ?? null;
  const acaba = tramoAtual
    ? payoffMonth(tramoAtual.startsOn, credito!.tramos.reduce((s, t) => s + t.months, 0))
    : plan?.monthsToPayOff != null
      ? payoffMonth(today, plan.monthsToPayOff)
      : null;

  const meta: React.ReactNode[] = [];
  if (isDebt) {
    if (prestacaoCents)
      meta.push(
        <span key="p">
          <span className="dinheiro">{formatCents(prestacaoCents)}</span> por mês
        </span>,
      );
    if (acaba) meta.push(`até ${mesEAno(acaba)}`);
  } else {
    if (yearlyInterest > 0) meta.push(`rende ${pct(a.interestRatePct!)} ao ano`);
    if (stored?.location) meta.push(stored.location);
    else if (a.purchasedAt) meta.push(`desde ${mesEAno(a.purchasedAt.slice(0, 7))}`);
  }
  // Com quota parcial, o valor da linha é só a tua parte. Sem o dizer, alguém
  // corrigia o valor para o dobro e passava a contar a casa toda.
  if (quota < 1) meta.push(`${quotaLabel} é teu`);

  const aviso = credito?.problem
    ? "Falta um dado para calcular a prestação"
    : plan?.neverPaysOff
      ? "A este ritmo nunca fica paga"
      : null;

  const detalhe = (
    <div className="space-y-4">
      <div>
        <p className="eyebrow">{isDebt ? "Falta pagar" : "Vale hoje"}</p>
        <p className="mt-1 font-display text-3xl font-semibold tracking-tight tnum">
          <span className="dinheiro">{formatCents(a.currentValueCents)}</span>
        </p>
        {quota < 1 ? (
          <p className="mt-1 text-sm text-fg-muted">
            É a tua parte: {quotaLabel} de{" "}
            <span className="dinheiro">{formatCents(assetTotalValueCents(a))}</span>.
          </p>
        ) : null}
        {/* A estimativa da zona, na mesma base que o número de cima: com quota
            parcial, pôr aqui o valor inteiro fazia-a parecer o dobro do que é.
            É uma referência, não uma avaliação. */}
        {zonaCents !== null ? (
          <p className="mt-1 text-sm text-fg-muted">
            Ao preço da zona seriam{" "}
            <span className="dinheiro">{formatCents(Math.round(zonaCents * quota))}</span>
            {zona ? ` (${zona.ratio >= 1 ? "+" : ""}${Math.round((zona.ratio - 1) * 100)}%)` : ""}.
          </p>
        ) : null}
      </div>

      {credito ? <CreditoResumo plano={credito} periodos={terms!.periods} /> : null}

      {/*
        Duas razões diferentes para não haver prazo, e a diferença importa a
        quem lê: numa a dívida cresce, na outra desce tão devagar que não acaba
        em vida útil nenhuma. Antes esta segunda aparecia como "100 anos" e uma
        soma de juros — um número inventado com ar de resposta.
      */}
      {plan && plan.neverPaysOff ? (
        <p className="text-sm text-warn">
          {(plan.monthlyPaymentCents ?? 0) <= (plan.nextInterestCents ?? 0) ? (
            <>
              A prestação de <span className="dinheiro">{formatCents(plan.monthlyPaymentCents ?? 0)}</span> não chega para os{" "}
              <span className="dinheiro">{formatCents(plan.nextInterestCents ?? 0)}</span> de juro do mês: assim a dívida cresce.
            </>
          ) : (
            <>
              A prestação de <span className="dinheiro">{formatCents(plan.monthlyPaymentCents ?? 0)}</span> cobre os{" "}
              <span className="dinheiro">{formatCents(plan.nextInterestCents ?? 0)}</span> de juro por pouco e só abate{" "}
              <span className="dinheiro">{formatCents(plan.nextPrincipalCents ?? 0)}</span> por mês: a este ritmo não salda em
              cem anos.
            </>
          )}
        </p>
      ) : null}

      {plan && plan.monthsToPayOff !== null ? (
        <div className="space-y-1.5 text-sm text-fg-muted">
          <p>
            <span className="tnum text-fg"><span className="dinheiro">{formatCents(plan.monthlyPaymentCents ?? 0)}</span></span> por
            mês{plan.paymentIsEstimated ? " (estimada pelo prazo)" : ""}
            {a.interestRatePct ? (
              <>
                {" · "}
                <span className="tnum">{String(a.interestRatePct).replace(".", ",")}%</span>
                {rateLabel ? ` ${rateLabel}` : ""}
              </>
            ) : null}
          </p>
          <p>
            Último pagamento em{" "}
            <span className="text-fg">
              {mesEAno(payoffMonth(today, plan.monthsToPayOff))}
            </span>
            , daqui a {formatMonths(plan.monthsToPayOff)}
            {plan.totalInterestCents ? (
              <>
                {", com "}
                <span className="tnum text-fg"><span className="dinheiro">{formatCents(plan.totalInterestCents)}</span></span> de
                juros até lá
              </>
            ) : null}
            .
          </p>
          {plan.nextInterestCents ? (
            <p className="text-fg-muted">
              Da próxima prestação, <span className="dinheiro">{formatCents(plan.nextInterestCents)}</span> é juro e{" "}
              <span className="dinheiro">{formatCents(plan.nextPrincipalCents ?? 0)}</span> abate mesmo à dívida.
            </p>
          ) : null}
        </div>
      ) : null}

      {yearlyInterest > 0 ? (
        <p className="text-sm text-fg-muted">
          <span className="tnum">{String(a.interestRatePct).replace(".", ",")}%</span> ao ano
          {rateLabel ? `, ${rateLabel}` : ""}: rende cerca de{" "}
          <span className="tnum text-credit"><span className="dinheiro">{formatCents(yearlyInterest)}</span></span> por ano.
        </p>
      ) : null}

      {/*
        O líquido: o que o bem vale menos o que falta pagar dele.
        A pergunta que toda a gente faz sobre a sua casa, e que só existia
        diluída no total do património.
      */}
      {liquido ? (
        <p className="text-sm text-fg-muted">
          Líquido:{" "}
          <span
            className={`font-mono tnum ${liquido.liquidoCents >= 0 ? "text-credit" : "text-debt"}`}
          >
            <span className="dinheiro">{formatCents(liquido.liquidoCents)}</span>
          </span>{" "}
          <span>
            (falta pagar <span className="dinheiro">{formatCents(liquido.dividaCents)}</span> em{" "}
            {liquido.creditos.map((c) => c.name).join(", ")}
            {liquido.pagoPct !== null ? `. ${liquido.pagoPct}% já é teu` : ""}
            {liquido.liquidoCents < 0
              ? ". Deves mais do que ele vale, o que é normal nos primeiros anos"
              : ""}
            ).
          </span>
        </p>
      ) : null}

      {a.purchasedAt || stored?.location ? (
        <p className="text-sm text-fg-muted">
          {[
            stored?.location,
            a.purchasedAt ? `${isDebt ? "Começou em" : "Desde"} ${diaPorExtenso(a.purchasedAt)}` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      ) : null}

      {a.notes ? <p className="text-sm text-fg-muted">{a.notes}</p> : null}
    </div>
  );

  return {
    id: a.id,
    nome: a.name,
    valorCents: a.currentValueCents,
    taxaPct: a.interestRatePct ?? null,
    meta: meta.length > 0 ? meta.map((m, i) => <span key={i}>{i > 0 ? <> · {m}</> : m}</span>) : null,
    aviso,
    valor: <span className="dinheiro">{formatCents(a.currentValueCents)}</span>,
    detalhe,
    // O formulário edita o que está GRAVADO, e não a vista: o valor de um
    // imóvel pode vir estimado pela zona, e gravar sem tocar em nada fixava a
    // estimativa como se alguém a tivesse escrito.
    formulario: {
      id: a.id,
      name: a.name,
      kind: a.kind,
      quantity: stored?.quantity ?? a.quantity,
      unitCostCents: stored?.unitCostCents ?? a.unitCostCents,
      unitPriceCents: a.unitPriceCents,
      valueCents: stored ? (stored.valueCents ?? null) : a.valueCents,
      contractedAmountCents: stored?.contractedAmountCents ?? null,
      purchasedAt: a.purchasedAt,
      areaM2: stored?.areaM2 ?? null,
      location: stored?.location ?? null,
      priceRefCents: stored?.priceRefCents ?? null,
      priceRefSource: stored?.priceRefSource ?? null,
      priceRefGeocod: stored?.priceRefGeocod ?? null,
      purchasePriceCents: stored?.purchasePriceCents ?? null,
      worksCents: stored?.worksCents ?? null,
      notes: a.notes,
      interestRatePct: a.interestRatePct,
      monthlyPaymentCents: a.monthlyPaymentCents,
      termMonths: a.termMonths,
      rateKind: a.rateKind,
      maturityDate: stored?.maturityDate ?? null,
      // Já validado: o formulário nunca vê o `jsonb` em cru.
      creditTerms: terms,
      ownershipPct: stored?.ownershipPct ?? null,
      coOwnerMemberId: stored?.coOwnerMemberId ?? null,
      symbol: stored?.symbol ?? null,
      financesAssetId: stored?.financesAssetId ?? null,
    },
    anexos,
  };
}
