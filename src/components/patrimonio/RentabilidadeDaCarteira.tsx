import Link from "next/link";
import { GraficoContraIndice } from "@/components/GraficoContraIndice";
import { JanelasContraIndice } from "@/components/JanelasContraIndice";
import { ComoSeCalcula } from "@/components/ui/ComoSeCalcula";
import { formatCents } from "@/lib/domain";
import { buildPortfolioReturn } from "@/lib/services/portfolio-service";
import { pctComSinal } from "./formato";

/**
 * Rentabilidade da carteira, e a comparação com os índices.
 *
 * A comparação aplica ao índice os mesmos reforços nas mesmas datas. Dizer "o
 * S&P 500 subiu 20% e eu subi 8%" ignora que a maior parte do dinheiro pode ter
 * entrado no último mês, e nesse caso os 20% do índice nunca estiveram
 * disponíveis para esse dinheiro.
 */
export async function RentabilidadeDaCarteira({
  spaceId,
  contaminado,
}: {
  spaceId: string;
  /** Há movimentos com valores impossíveis na carteira? Ver em baixo. */
  contaminado: boolean;
}) {
  const ret = await buildPortfolioReturn(spaceId).catch(() => null);
  if (!ret) return null;

  return (
    <section className="card p-5 sm:p-6">
      <h2 className="mb-4 font-display text-xl font-semibold tracking-tight">Rentabilidade da carteira</h2>

      {/*
        A recusa, e não um aviso ao lado dos números.

        Com um movimento com o separador decimal trocado, esta secção mostrava
        950 432 € investidos, 270 843 € de valor e uma TIR de +13,3% — três
        números que se contradizem, e o único que salta à vista é o verde. Uma
        taxa é a coisa mais fácil de acreditar de toda esta página: não se
        confere contra nada, e uma pessoa lembra-se dela muito depois de ter
        esquecido de onde veio.

        A comparação com o índice cai pela mesma razão: aplica ao índice os
        MESMOS reforços, e se os reforços estão inflacionados o "estás atrás
        183 293 €" é uma dívida imaginária.
      */}
      {contaminado ? (
        <div
          role="alert"
          className="mb-4 rounded-inner bg-debt/10 px-4 py-3 text-sm leading-relaxed text-fg-muted"
        >
          <p className="text-fg">
            Não mostro a rentabilidade enquanto houver movimentos com valores
            impossíveis.
          </p>
          <p className="mt-1">
            Estão em &ldquo;Por tratar&rdquo;, no princípio desta página. Um deles
            chega para inflacionar o dinheiro que entrou e estragar a taxa.
          </p>
        </div>
      ) : null}

      <div className="grid gap-5 sm:grid-cols-3">
        <div>
          <p className="eyebrow">Dinheiro que entrou</p>
          <p
            className={`mt-0.5 font-display text-2xl font-semibold tracking-tight tnum ${contaminado ? "text-fg-faint line-through" : "text-fg"}`}
            title={contaminado ? "Inflacionado por movimentos com valores impossíveis." : undefined}
          >
            <span className="dinheiro">{formatCents(ret.investedCents)}</span>
          </p>
        </div>
        <div>
          <p className="eyebrow">Vale hoje</p>
          <p className="mt-0.5 font-display text-2xl font-semibold tracking-tight tnum text-fg">
            <span className="dinheiro">{formatCents(ret.currentValueCents)}</span>
          </p>
          {/*
            O que já se vendeu não está aqui, e tinha de ser dito.

            O "dinheiro que entrou" inclui as compras das posições já vendidas;
            o "vale hoje" não inclui nada do que elas devolveram. Sem esta
            linha, o ganho aparente ficava mais pequeno do que o real por todo o
            dinheiro que passou por posições fechadas — e um resultado já
            realizado é tão real como o que ainda está em carteira. Mais: já
            está garantido.
          */}
          {ret.proceedsCents > 0 ? (
            <p className="mt-1 text-[0.8125rem] leading-snug text-fg-muted">
              Mais <span className="dinheiro">{formatCents(ret.proceedsCents)}</span> que já saíram em vendas, com{" "}
              <span className={ret.realizedGainCents >= 0 ? "text-credit" : "text-debt"}>
                {ret.realizedGainCents >= 0 ? "+" : ""}
                <span className="dinheiro">{formatCents(ret.realizedGainCents)}</span>
              </span>{" "}
              de resultado já garantido.
            </p>
          ) : null}
        </div>
        <div>
          <p className="eyebrow">Taxa anual (TIR)</p>
          <p
            className={`mt-0.5 font-display text-2xl font-semibold tracking-tight tnum ${
              ret.annualPct === null ? "text-fg-faint" : ret.annualPct >= 0 ? "text-credit" : "text-debt"
            }`}
          >
            {contaminado || ret.annualPct === null
              ? "por calcular"
              : pctComSinal(ret.annualPct)}
          </p>
        </div>
      </div>

      {ret.missingPrice > 0 ? (
        <div className="mt-4 text-sm text-fg-muted">
          <p className="text-warn">
            {ret.missingPrice === 1
              ? "Um investimento ainda em carteira está sem preço atual: conta"
              : `${ret.missingPrice} investimentos ainda em carteira estão sem preço atual: contam`}{" "}
            pelo que custaram, por isso o valor de hoje está por baixo do real.
          </p>
          {/* Quais são, com link. A contagem sozinha era um beco: numa carteira
              de cinquenta, "8 sem preço" não diz por onde começar. */}
          <p className="mt-1">
            {ret.semPreco.map((a, i) => (
              <span key={a.id}>
                {i > 0 ? ", " : ""}
                <Link
                  href={`/patrimonio/ativos/${a.id}`}
                  className="text-fg underline underline-offset-4"
                >
                  {a.name}
                </Link>
              </span>
            ))}
            .
          </p>
        </div>
      ) : null}

      <ComoSeCalcula className="mt-2">
        {/* No resumo é o custo do que ainda se tem; aqui somam-se todas as
            compras. Chamar "investido" às duas fazia-as parecer contradizer-se. */}
        <p>
          O dinheiro que entrou soma todas as compras, incluindo as de posições já vendidas. A taxa
          anual (TIR) conta com quando entrou cada euro: um reforço do mês passado ainda não teve
          tempo de render um ano.
        </p>
      </ComoSeCalcula>

      {/* A comparação com o índice desaparece inteira quando os reforços estão
          inflacionados: ela aplica ao índice os MESMOS reforços, e "estás atrás
          183 293 €" a partir de dinheiro que nunca entrou é uma dívida
          imaginária — pior do que não comparar. */}
      <div className={`mt-6 border-t border-hair pt-5 ${contaminado ? "hidden" : ""}`}>
        <h3 className="font-display text-lg font-semibold tracking-tight">
          E se tivesse ido para um índice?
        </h3>
        <p className="mt-1 text-sm text-fg-muted">
          O mesmo dinheiro, nas mesmas datas, num fundo que segue o mercado.
        </p>
        {/*
          Sobre que parte da carteira é que isto fala.

          Um investimento sem preço atual conta pelo que custou. Se o dinheiro
          dele comprasse unidades do índice na mesma, o índice valorizava-o e a
          carteira mantinha-o congelado — nascia um desnível que não veio do
          mercado, veio de faltar uma cotação. Ficam de fora dos dois lados, e
          isso tem de ser dito: senão a comparação de uma parte lê-se como a
          comparação de tudo.
        */}
        {ret.foraDaComparacaoCents > 0 ? (
          <p className="mt-2 text-sm text-fg-muted">
            Ficam de fora <span className="dinheiro">{formatCents(ret.foraDaComparacaoCents)}</span> de{" "}
            {ret.missingPrice === 1
              ? "um investimento sem preço atual"
              : `${ret.missingPrice} investimentos sem preço atual`}
            , que não se comparam com nada. A taxa anual segue a mesma regra.
          </p>
        ) : null}

        <ul className="mt-5 grid gap-x-10 gap-y-8 xl:grid-cols-2">
          {ret.benchmarks.map((b) => (
            <li key={b.id} className="min-w-0">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h4 className="text-sm font-medium text-fg">{b.label}</h4>
                {b.comparison ? (
                  <p
                    className={`font-mono text-lg tnum ${
                      b.comparison.differenceCents >= 0 ? "text-credit" : "text-debt"
                    }`}
                  >
                    {b.comparison.differenceCents >= 0 ? "+" : ""}
                    <span className="dinheiro">{formatCents(b.comparison.differenceCents)}</span>
                  </p>
                ) : null}
              </div>
              {b.comparison ? (
                <p className="mt-0.5 text-sm text-fg-muted">
                  No índice terias{" "}
                  <span className="tnum text-fg">
                    <span className="dinheiro">{formatCents(b.comparison.benchmarkValueCents)}</span>
                  </span>
                  , tens{" "}
                  <span className="tnum text-fg">
                    <span className="dinheiro">{formatCents(b.comparison.portfolioValueCents)}</span>
                  </span>
                  .{" "}
                  {b.comparison.differenceCents >= 0
                    ? "Estás à frente."
                    : "Estás atrás."}
                  {/*
                    Sem esta frase, os dois valores contradizem o "Vale hoje"
                    logo acima e não há nada a explicar a diferença. Ambos
                    contam o dinheiro que já saiu para a conta, porque o índice
                    levou com as mesmas saídas nas mesmas datas — e sem isso o
                    valor dele chega a sair negativo em quem vendeu com lucro.
                  */}
                  {b.comparison.withdrawnCents > 0 ? (
                    <>
                      {" "}
                      Os dois incluem os{" "}
                      <span className="tnum">
                        <span className="dinheiro">{formatCents(b.comparison.withdrawnCents)}</span>
                      </span>{" "}
                      que já voltaram de vendas e dividendos.
                    </>
                  ) : null}
                </p>
              ) : (
                <p className="mt-0.5 text-sm text-fg-muted">{b.problem}</p>
              )}
              {/* O caminho, por baixo do número. Ver `GraficoContraIndice`. */}
              {b.comparison && b.serie.length >= 2 ? (
                <GraficoContraIndice pontos={b.serie} label={b.label} />
              ) : null}
              {/* "Valeu a pena?" está acima; isto responde a "e agora?". */}
              <JanelasContraIndice janelas={b.janelas} label={b.label} />
              <p className="mt-2 text-xs text-fg-muted">
                {b.description}
                {b.symbol && b.lastDate
                  ? ` Cotação ${b.symbol}, fecho de ${new Date(`${b.lastDate}T00:00:00Z`).toLocaleDateString("pt-PT")}.`
                  : ""}
              </p>
              {/* Um índice cotado noutra moeda mede o mercado e o câmbio à
                  mistura. Dizê-lo evita que uma diferença vinda do dólar seja
                  lida como se viesse do mercado. */}
              {b.comparison && b.currency && b.currency !== "EUR" ? (
                <p className="mt-1 text-xs text-fg-muted">
                  Este está cotado em {b.currency}, por isso a diferença acima
                  inclui o câmbio e não é só mercado. É a alternativa que havia:
                  o equivalente em euros não deu cotações.
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

