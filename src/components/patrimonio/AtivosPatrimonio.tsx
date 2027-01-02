import { Suspense } from "react";
import Link from "next/link";
import { ListaDeBens } from "@/components/AssetListSort";
import { DatasAProximar } from "@/components/DatasAProximar";
import { DescobrirMarcas } from "@/components/DescobrirMarcas";
import { InvestmentGrid } from "@/components/InvestmentGrid";
import { RefreshQuotesButton } from "@/components/RefreshQuotesButton";
import { Cabecalho } from "@/components/ui/Cabecalho";
import { Vazio } from "@/components/ui/Vazio";
import { ASSET_KIND_LABELS, formatCents, type ResumoDoTipo } from "@/lib/domain";
import { quantos } from "@/lib/texto";
import { AdicionarBem } from "./AdicionarBem";
import { PorTratar } from "./PorTratar";
import { RentabilidadeDaCarteira } from "./RentabilidadeDaCarteira";
import { prepararBem } from "./bem";
import type { DadosDoPatrimonio } from "./dados";
import { pct } from "./formato";

/** O que se tem, arrumado por tipo. */
export function AtivosPatrimonio({ d }: { d: DadosDoPatrimonio }) {
  const { shown, byKind, net, stored, rates } = d;
  const opcoes = {
    members: d.memberOptions,
    bensFinanciaveis: d.bensFinanciaveis,
    podeLerContrato: d.podeLerContrato,
  };
  /*
    A importação não é um sítio onde se esteja: é uma coisa que se faz de vez em
    quando e que acaba aqui, nesta lista. Por isso é um botão, e não um separador.
  */
  const acoes = (
    <>
      <Link href="/patrimonio/importar" className="btn-secondary">
        Importar da corretora
      </Link>
      <AdicionarBem contexto="ativos" {...opcoes} />
    </>
  );
  const listas = d.kindsToShow.filter((k) => k !== "investimento" && (byKind.get(k) ?? []).length > 0);
  const investimentos = byKind.get("investimento") ?? [];

  if (shown.length === 0) {
    return (
      <>
        <Cabecalho titulo="Ativos" frase="Contas, investimentos, imóveis e outros bens." />
        <Vazio icone="patrimonio" titulo="Ainda não registaste nada" acao={acoes}>
          Começa por uma conta ou um investimento. Se tens uma corretora, o ficheiro dela traz as
          compras todas de uma vez.
        </Vazio>
      </>
    );
  }

  return (
    <>
      <Cabecalho
        titulo="Ativos"
        frase={
          <>
            Tens <span className="dinheiro text-fg">{formatCents(net.totalAssetsCents)}</span> em{" "}
            {quantos(shown.length, "ativo")}.
            {rates.annualInterestCents > 0 ? (
              <>
                {" "}
                Rendem <span className="dinheiro">{formatCents(rates.annualInterestCents)}</span> de juros
                por ano.
              </>
            ) : null}
          </>
        }
        acoes={acoes}
      />

      <PorTratar d={d} />

      {listas.length > 0 ? (
        <div className={`grid items-start gap-5 ${listas.length > 1 ? "xl:grid-cols-2" : ""}`}>
          {listas.map((kind) => (
            <ListaDeBens
              key={kind}
              titulo={ASSET_KIND_LABELS[kind]}
              resumo={<ResumoDoGrupo resumo={d.resumoDe(kind)} />}
              opcoes={opcoes}
              bens={(byKind.get(kind) ?? []).map((a) =>
                prepararBem({
                  asset: a,
                  stored: stored.find((s) => s.id === a.id) ?? null,
                  today: d.today,
                  liquido: d.liquidos.get(a.id) ?? null,
                  anexos: d.anexosDe(a.id),
                }),
              )}
            />
          ))}
        </div>
      ) : null}

      {investimentos.length > 0 ? (
        <section aria-label={ASSET_KIND_LABELS.investimento} className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
            <div>
              <h2 className="font-display text-xl font-semibold tracking-tight">
                {ASSET_KIND_LABELS.investimento}
              </h2>
              <p className="text-[0.8125rem] text-fg-muted">
                <ResumoDoGrupo resumo={d.resumoDe("investimento")} />
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {/* Só quando há mesmo algum por resolver. */}
              {d.semMarca > 0 ? <DescobrirMarcas /> : null}
              {stored.some((s) => s.kind === "investimento" && s.symbol) ? <RefreshQuotesButton /> : null}
            </div>
          </div>

          {/*
            Os investimentos em grelha de cartões; o resto em linha. Numa
            carteira com uma dúzia de ações o que se faz é PROCURAR uma, e para
            isso o emblema com cor própria e o ticker valem mais do que uma
            lista onde todas as linhas se parecem.
          */}
          <InvestmentGrid
            items={investimentos.map((a) => {
              // O símbolo vive no ativo gravado, não na vista calculada, e é
              // dele que sai a cor do emblema.
              const s = stored.find((x) => x.id === a.id);
              return {
                id: a.id,
                name: a.name,
                symbol: s?.symbol ?? null,
                exchange: s?.exchange ?? null,
                temLogo: Boolean(s?.logoDomain),
                quantity: a.quantity ?? 0,
                unitCostCents: a.unitCostCents ?? null,
                unitPriceCents: a.unitPriceCents ?? null,
                currentValueCents: a.currentValueCents,
                gainCents: a.missingPrice ? null : a.gainCents,
                gainPct: a.missingPrice ? null : a.gainPct,
                tradeCount: (d.tradesByAsset.get(a.id) ?? []).length,
                quoteDate: d.quoteDateOf.get(a.id) ?? null,
                quoteProblem: d.quoteProblemOf.get(a.id) ?? null,
              };
            })}
          />

          {/* As datas a caminho: a única coisa desta página com prazo, porque
              uma data-ex que passa não volta. */}
          {d.investimentosEmCarteira.length > 0 ? (
            <DatasAProximar datas={d.datasProximas} porConsultar={d.datasPorConsultar} />
          ) : null}
        </section>
      ) : null}

      {/* Atrás de um Suspense, de propósito: é o trabalho mais caro da app
          (dois índices, sete janelas, série mensal) e a lista já está pronta. */}
      {investimentos.length > 0 ? (
        <Suspense
          fallback={
            <div className="card h-48 animate-pulse" role="status" aria-label="A comparar com os índices" />
          }
        >
          <RentabilidadeDaCarteira spaceId={d.ctx.space.id} contaminado={d.gralhas.length > 0} />
        </Suspense>
      ) : null}
    </>
  );
}

/**
 * Os números de um grupo, por baixo do nome dele.
 *
 * Mostra só o que existe: onde não há custo registado não há percentagem, e um
 * zero ali lia-se como "não ganhaste nada" quando o que se passa é que a
 * pergunta não se aplica àquele tipo de bem.
 */
function ResumoDoGrupo({ resumo }: { resumo: ResumoDoTipo }) {
  return (
    <>
      <span className="dinheiro text-fg">{formatCents(resumo.valorCents)}</span>
      {" · "}
      {quantos(resumo.quantos, "ativo")}
      {resumo.ganhoPct !== null ? (
        <>
          {" · "}
          <span className={resumo.ganhoCents! >= 0 ? "text-credit" : "text-debt"}>
            {resumo.ganhoCents! >= 0 ? "+" : ""}
            {pct(resumo.ganhoPct)}
          </span>
        </>
      ) : null}
      {/* Quantos ficaram de fora do ganho. Sem isto, a percentagem parecia
          cobrir a carteira toda quando cobre só parte dela. */}
      {resumo.semPreco > 0 ? ` · ${resumo.semPreco} sem preço, fora do ganho` : null}
    </>
  );
}
