"use client";

/**
 * A calculadora de avaliação: pressupostos de um lado, conclusão do outro.
 *
 * **Calcula no browser e não grava nada até se guardar.** Mexe-se num
 * pressuposto e o resultado muda à frente de quem mexe, que é a única forma de
 * perceber o quanto depende do que se assumiu. Por isso os dois estão sempre à
 * vista: no computador em duas colunas, no telemóvel com o resultado numa barra
 * por cima da navegação. Com o resultado no fim da página, mexia-se às cegas.
 *
 * **Os campos agrupam-se pela pergunta a que respondem** e cada termo de bolsa
 * traz por baixo o que quer dizer. O que quase ninguém mexe está recolhido, mas
 * com o valor à vista no título: um pressuposto escondido tem de se saber que
 * existe.
 */

import { useMemo, useState } from "react";
import {
  CENARIOS_POR_OMISSAO,
  avaliarCenarios,
  cenariosDoHistorico,
  contasNaMoedaDaCotacao,
  formatNaMoeda,
  type AvaliacaoPonderada,
  type CambioDasContas,
  type CenarioDcf,
  type CenarioId,
  type EtapaAvaliacao,
  type Fundamentais,
} from "@/lib/domain";
import { lerNumero as num, pctTxt, resumirAvaliacao, type Veredicto } from "@/lib/avaliacao-ecra";
import { ComoSeCalcula } from "./ui/ComoSeCalcula";
import { Folha } from "./ui/Folha";
import { Icone } from "./ui/Icones";
import { PreencherAtivoDoDcf } from "./PreencherAtivoDoDcf";
import { GuardarAvaliacao } from "./GuardarAvaliacao";
import { BuscarFundamentais } from "./BuscarFundamentais";
import { HistoricoGrafico } from "./HistoricoGrafico";
import { SeriesFundamentais } from "./SeriesFundamentais";
import { EscolherMoeda } from "./EscolherMoeda";
import { CompararComSetor, type EstudoAnterior } from "./CompararComSetor";

/** Em milhares de milhões, que é como estes números vêm num relatório. */
function bilioesParaCents(v: string): number {
  const n = num(v);
  return Number.isFinite(n) ? Math.round(n * 1_000_000_000 * 100) : Number.NaN;
}

/**
 * O que o funil manda para cá.
 *
 * **Vem do servidor, lido pelo id, e não do endereço.** Um DCF tem onze
 * pressupostos; enfiá-los no URL dava um endereço ilegível e — pior — deixava
 * qualquer pessoa fabricar um estudo com os números que quisesse, à espera que
 * alguém carregasse em guardar sem reparar. Aqui só o id viaja, e a página
 * confronta-o com o ambiente antes de ler seja o que for.
 */
export interface VindoDoFunil {
  /** A linha do funil a preencher, quando isto veio de lá. */
  id: string | null;
  /** A fase em que a empresa está, para não a tirar de "Comprada" sem querer. */
  etapa?: EtapaAvaliacao | null;
  nome: string;
  simbolo: string;
  /**
   * Os pressupostos do último estudo, quando o há.
   *
   * Sem isto, "Reavaliar" abria um formulário vazio e obrigava a reescrever
   * onze campos — e quem os reescreve de memória não está a rever um estudo,
   * está a fazer outro. Uma reavaliação é uma comparação com o que se assumiu
   * da última vez.
   */
  estudo?: {
    fcfBilioes: number;
    acoesBilioes: number;
    dividaLiquidaBilioes: number;
    descontoPct: number;
    perpetuoPct: number;
    anos: number;
    margemPct: number;
    precoUnidade: number | null;
    cenarios: CenarioDcf[] | null;
    /** `null` num estudo antigo, que não a guardou. */
    moeda: string | null;
  } | null;
  notas?: string;
}

/** Em português: 8.5 escreve-se 8,5. */
function txt(v: number | null | undefined): string {
  return v === null || v === undefined ? "" : String(v).replace(".", ",");
}

export function DcfCalculadora({
  doFunil,
  anteriores = [],
}: {
  doFunil?: VindoDoFunil;
  /** Estudos anteriores com rácios, para a comparação por setor. */
  anteriores?: readonly EstudoAnterior[];
}) {
  const e = doFunil?.estudo ?? null;

  const [nome, setNome] = useState(doFunil?.nome ?? "");
  const [simbolo, setSimbolo] = useState(doFunil?.simbolo ?? "");

  // Dados da empresa, em milhares de milhões.
  const [fcf, setFcf] = useState(txt(e?.fcfBilioes));
  const [acoes, setAcoes] = useState(txt(e?.acoesBilioes));
  /**
   * O estudo guardado tem a dívida **líquida**; o formulário tem dívida e caixa
   * em separado, e deriva a líquida delas. Reconstrói-se pondo tudo na dívida e
   * a caixa a zero: o número que entra na conta é o mesmo, e os dois campos
   * continuam editáveis se alguém quiser voltar a separá-los. Inventar uma
   * repartição que não foi gravada era mostrar dois números que ninguém escreveu.
   */
  const [divida, setDivida] = useState(txt(e?.dividaLiquidaBilioes));
  const [caixa, setCaixa] = useState(e ? "0" : "");
  const [preco, setPreco] = useState(txt(e?.precoUnidade));
  /** A moeda de tudo o que está escrito. Vazia enquanto ninguém a disser. */
  const [moeda, setMoeda] = useState(e?.moeda ?? "");

  // Parâmetros.
  const [margem, setMargem] = useState(e ? txt(e.margemPct) : "30");
  const [desconto, setDesconto] = useState(e ? txt(e.descontoPct) : "8,5");
  const [perpetuo, setPerpetuo] = useState(e ? txt(e.perpetuoPct) : "2");
  const [anos, setAnos] = useState(e ? txt(e.anos) : "10");

  const [cenarios, setCenarios] = useState<CenarioDcf[]>(e?.cenarios ?? CENARIOS_POR_OMISSAO);
  const [notas, setNotas] = useState(doFunil?.notas ?? "");

  /** As contas que a fonte trouxe, para o historial e os avisos. */
  const [contas, setContas] = useState<Fundamentais | null>(null);
  const [cambio, setCambio] = useState<CambioDasContas | null>(null);
  const [semCambio, setSemCambio] = useState(false);
  const [cenariosDaFonte, setCenariosDaFonte] = useState(false);

  const mexer = (id: CenarioId, campo: keyof CenarioDcf, valor: number) =>
    setCenarios((cs) => cs.map((c) => (c.id === id ? { ...c, [campo]: valor } : c)));

  /**
   * A dívida líquida é derivada, e não escrita.
   *
   * Escrevê-la à mão ao lado da dívida e da caixa dava três campos em que dois
   * mandam no terceiro — e mais cedo ou mais tarde deixavam de bater certo.
   */
  const dividaLiquidaCents = useMemo(() => {
    const d = divida.trim() ? bilioesParaCents(divida) : 0;
    const c = caixa.trim() ? bilioesParaCents(caixa) : 0;
    return (Number.isFinite(d) ? d : 0) - (Number.isFinite(c) ? c : 0);
  }, [divida, caixa]);

  const avaliacao = useMemo(() => {
    if (!fcf.trim() || !acoes.trim()) return null;
    return avaliarCenarios({
      base: {
        fcfCents: bilioesParaCents(fcf),
        crescimentoPerpetuoPct: num(perpetuo),
        descontoPct: num(desconto),
        anos: num(anos),
        anosPrimeiraFase: Math.ceil(num(anos) / 2),
        dividaLiquidaCents,
        acoes: num(acoes) * 1_000_000_000,
        precoAtualCents: preco.trim() ? Math.round(num(preco) * 100) : null,
      },
      cenarios,
      margemPct: num(margem),
    });
  }, [fcf, acoes, perpetuo, desconto, anos, dividaLiquidaCents, preco, cenarios, margem]);

  const ok = avaliacao && "ok" in avaliacao ? avaliacao.ok : null;
  const erro = avaliacao && "erro" in avaliacao ? avaliacao.erro : null;
  const precoCents = preco.trim() && Number.isFinite(num(preco)) ? Math.round(num(preco) * 100) : null;
  const resumo = ok ? resumirAvaliacao(ok, precoCents) : null;

  const somaProb = cenarios.reduce((s, c) => s + (Number.isFinite(c.probabilidadePct) ? c.probabilidadePct : 0), 0);
  const somaErrada = Math.abs(somaProb - 100) > 0.5;
  const meio = Math.ceil(num(anos) / 2) || 5;

  const emFalta = [
    ...(fcf.trim() ? [] : ["o fluxo de caixa livre"]),
    ...(acoes.trim() ? [] : ["as ações em circulação"]),
  ];
  const falta = `${emFalta.length === 1 && fcf.trim() === "" ? "falta" : "faltam"} ${emFalta.join(" e ")}.`;

  const dinheiro = (cents: number) => formatNaMoeda(cents, moeda || null);

  function receber(d: Fundamentais, taxa: CambioDasContas | null) {
    const c = contasNaMoedaDaCotacao(d, taxa);
    // O que a fonte não trouxe fica como estava, menos quando a moeda é outra:
    // uma dívida em euros ao lado de um fluxo em dólares dava uma conta errada.
    const outraMoeda = (c.moeda ?? "") !== moeda || c.semCambio;
    const por = (v: number | null, set: (t: string) => void) => {
      if (v !== null) set(txt(v));
      else if (outraMoeda) set("");
    };
    setContas(d);
    setMoeda(c.moeda ?? "");
    setCambio(c.semCambio ? null : taxa);
    setSemCambio(c.semCambio);
    if (d.nome) setNome(d.nome);
    por(c.fcfBilioes, setFcf);
    if (d.acoesBilioes !== null) setAcoes(txt(d.acoesBilioes));
    por(c.dividaBilioes, setDivida);
    por(c.caixaBilioes, setCaixa);
    por(c.precoUnidade, setPreco);

    // Os cenários partem do que a empresa fez, e não de três números que a app
    // escolheu. Continuam todos editáveis e o ecrã diz de onde vieram — um
    // pressuposto sem origem visível é uma opinião da app com ar de conta.
    const sugeridos = cenariosDoHistorico(d.medias);
    if (sugeridos) {
      setCenarios((cs) =>
        cs.map((c) => {
          const [primeira, segunda] = sugeridos[c.id];
          return { ...c, crescimentoPct: primeira, crescimentoTardioPct: segunda };
        }),
      );
      setCenariosDaFonte(true);
    }
  }

  return (
    <div className="duas-colunas">
      <div className="min-w-0">
        <div className="card divide-y divide-hair2">
          <Grupo titulo="Empresa" pergunta="Que empresa é, quanto dinheiro gera e a quanto está?">
            <BuscarFundamentais simbolo={simbolo} aoMudar={setSimbolo} aoReceber={receber} />
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="min-w-0 sm:col-span-2">
                <Campo id="dcf-nome" label="Nome" valor={nome} onChange={setNome} placeholder="Alphabet" texto />
              </div>
              <div className="min-w-0">
                <label className="label" htmlFor="dcf-moeda">
                  Moeda
                </label>
                <EscolherMoeda
                  id="dcf-moeda"
                  valor={moeda}
                  aoMudar={setMoeda}
                  fixa={Boolean(contas?.moedaCotacao)}
                  ajudaId="dcf-moeda-ajuda"
                />
                <p id="dcf-moeda-ajuda" className="mt-1.5 text-xs leading-snug text-fg-faint">
                  {contas?.moedaCotacao
                    ? "É a moeda em que a ação cota. Tudo aqui fica nela."
                    : e && !e.moeda && !moeda
                      ? "Este estudo foi guardado sem moeda. Diz em qual estão os números."
                      : "A da cotação, para todos os valores. Mudá-la não converte nada."}
                </p>
              </div>
              <Campo
                id="dcf-preco"
                label="Cotação"
                unidade={moeda || undefined}
                valor={preco}
                onChange={setPreco}
                placeholder="409,75"
                ajuda="O preço de uma ação hoje na bolsa."
              />
              <Campo
                id="dcf-fcf"
                label="Fluxo de caixa livre"
                unidade="mM"
                moeda={moeda}
                valor={fcf}
                onChange={setFcf}
                placeholder="5,564"
                ajuda="O dinheiro que sobra num ano, depois de pagar as contas e os investimentos."
              />
              <Campo
                id="dcf-acoes"
                label="Ações em circulação"
                unidade="mM"
                valor={acoes}
                onChange={setAcoes}
                placeholder="0,283"
                ajuda="Em quantas partes se divide a empresa."
              />
            </div>
            <p className="text-xs text-fg-faint">
              mM são milhares de milhões: 283 milhões de ações escrevem-se 0,283.
            </p>
            {semCambio && contas ? (
              <p
                role="alert"
                className="rounded-inner border border-warn/40 bg-warn/10 px-4 py-3 text-[0.8125rem] leading-snug text-fg-muted"
              >
                Esta empresa apresenta contas em{" "}
                <strong className="font-medium text-fg">{contas.moedaRelato}</strong> e cota em{" "}
                <strong className="font-medium text-fg">{contas.moedaCotacao}</strong>, e não
                encontrei o câmbio. Escreve o fluxo, a dívida e a caixa já em {contas.moedaCotacao}.
              </p>
            ) : cambio ? (
              <p className="text-[0.8125rem] leading-snug text-fg-muted">
                A empresa apresenta contas em {cambio.de}. Passei-as para {cambio.para} ao câmbio do BCE
                de {new Date(`${cambio.data}T00:00:00Z`).toLocaleDateString("pt-PT", { timeZone: "UTC" })}:{" "}
                <span className="whitespace-nowrap font-mono tnum text-fg">
                  1 {cambio.de} = {txt(Number(cambio.taxa.toPrecision(5)))} {cambio.para}
                </span>
                .
              </p>
            ) : null}
          </Grupo>

          <Grupo titulo="Crescimento" pergunta="Quanto vai crescer esse dinheiro, por ano?">
            <div className="grid grid-cols-3 items-end gap-x-2 gap-y-2 sm:grid-cols-[6rem_repeat(3,minmax(0,1fr))] sm:items-center sm:gap-x-3">
              <span aria-hidden className="hidden sm:block" />
              <span aria-hidden className="text-xs text-fg-muted">Anos 1 a {meio}</span>
              <span aria-hidden className="text-xs text-fg-muted">Depois</span>
              <span aria-hidden className="text-xs text-fg-muted [overflow-wrap:anywhere]">Probabilidade</span>
              {cenarios.map((c) => (
                <div key={c.id} role="group" aria-label={LABEL[c.id]} className="contents">
                  <span className="col-span-3 mt-1.5 text-sm text-fg sm:col-span-1 sm:mt-0">{LABEL[c.id]}</span>
                  <CampoTabela
                    nome={`${LABEL[c.id]}: crescimento nos primeiros anos, em %`}
                    valor={c.crescimentoPct}
                    onChange={(v) => mexer(c.id, "crescimentoPct", v)}
                  />
                  <CampoTabela
                    nome={`${LABEL[c.id]}: crescimento nos anos seguintes, em %`}
                    valor={c.crescimentoTardioPct}
                    onChange={(v) => mexer(c.id, "crescimentoTardioPct", v)}
                  />
                  <CampoTabela
                    nome={`${LABEL[c.id]}: probabilidade, em %`}
                    valor={c.probabilidadePct}
                    onChange={(v) => mexer(c.id, "probabilidadePct", v)}
                  />
                </div>
              ))}
            </div>

            {somaErrada ? (
              <p role="alert" className="text-[0.8125rem] text-debt">
                As probabilidades somam {pctTxt(somaProb)} e têm de somar 100%.
              </p>
            ) : (
              <p className="text-xs leading-snug text-fg-faint">
                Três futuros possíveis, e quanto acreditas em cada um. As probabilidades somam 100%.
              </p>
            )}

            {cenariosDaFonte && contas ? (
              <p className="text-[0.8125rem] leading-snug text-fg-muted">
                Estas taxas partem do que a empresa fez:{" "}
                {contas.medias.crescimentoFcfPct !== null ? (
                  <>
                    o fluxo de caixa livre cresceu{" "}
                    <span className="text-fg">{pctTxt(contas.medias.crescimentoFcfPct)} ao ano</span>{" "}
                    nos últimos {contas.medias.anos} exercícios
                  </>
                ) : (
                  <>
                    as vendas cresceram{" "}
                    <span className="text-fg">{pctTxt(contas.medias.crescimentoReceitaPct ?? 0)} ao ano</span>
                  </>
                )}
                . O passado não é o futuro: muda-as se souberes melhor.
                {contas.estimativas.crescimento5aPct !== null ? (
                  <>
                    {" "}
                    Os analistas apontam{" "}
                    <span className="text-fg">{pctTxt(contas.estimativas.crescimento5aPct)} a cinco anos</span>.
                  </>
                ) : null}
              </p>
            ) : null}

            <Avancados resumo={`${anos.trim() || "?"} anos, depois ${perpetuo.trim() || "?"}% para sempre`}>
              <div className="grid gap-4 sm:grid-cols-2">
                <Campo
                  id="dcf-anos"
                  label="Anos de projeção"
                  valor={anos}
                  onChange={setAnos}
                  ajuda="Quantos anos se estimam um a um. Entre 1 e 20."
                />
                <Campo
                  id="dcf-perpetuo"
                  label="Crescimento perpétuo"
                  unidade="%"
                  valor={perpetuo}
                  onChange={setPerpetuo}
                  ajuda="Quanto cresce para sempre, depois desses anos. Perto da inflação é o habitual."
                />
              </div>
            </Avancados>
            <ComoSeCalcula titulo="Porquê duas fases">
              <p>
                Uma empresa que cresce 15% não cresce 15% durante dez anos: a concorrência chega e a
                base fica grande. Manter a taxa dos primeiros anos até ao fim inflaciona o valor do
                que vem depois, que já é a maior parte do resultado.
              </p>
            </ComoSeCalcula>
          </Grupo>

          <Grupo titulo="Risco" pergunta="Quanto exiges para arriscares o teu dinheiro?">
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo
                id="dcf-desconto"
                label="Taxa de desconto"
                unidade="%"
                valor={desconto}
                onChange={setDesconto}
                ajuda="Quanto queres ganhar por ano com esta empresa. Mais alta, preço justo mais baixo."
              />
              <Campo
                id="dcf-margem"
                label="Margem de segurança"
                unidade="%"
                valor={margem}
                onChange={setMargem}
                ajuda="O desconto que pedes sobre o preço justo, para o caso de estares a errar."
              />
            </div>
          </Grupo>

          <Grupo titulo="Balanço" pergunta="Quanto deve e quanto tem em caixa?">
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo
                id="dcf-divida"
                label="Dívida"
                unidade="mM"
                moeda={moeda}
                valor={divida}
                onChange={setDivida}
                placeholder="9,987"
                ajuda="O que deve a bancos e a quem lhe emprestou."
              />
              <Campo
                id="dcf-caixa"
                label="Caixa e equivalentes"
                unidade="mM"
                moeda={moeda}
                valor={caixa}
                onChange={setCaixa}
                placeholder="10,422"
                ajuda="O dinheiro que tem disponível já."
              />
            </div>
            <p className="text-[0.8125rem] leading-snug text-fg-muted">
              {divida.trim() || caixa.trim() ? (
                <>
                  Dívida líquida:{" "}
                  <span className="font-mono tnum text-fg">
                    {(dividaLiquidaCents / 100 / 1_000_000_000).toFixed(3).replace(".", ",").replace("-", "−")} mM
                    {moeda ? ` ${moeda}` : ""}
                  </span>
                  , a dívida menos a caixa. É o que se tira ao valor da empresa.
                </>
              ) : (
                "Em branco, a conta assume que não deve nada nem tem nada em caixa."
              )}
            </p>
          </Grupo>
        </div>

        {/*
          O resultado no telemóvel e no tablet, por cima da barra de navegação.
          É o último filho desta coluna de propósito: quando se chega ao
          resultado a sério, pára ali e deixa de tapar o resto.
        */}
        <a
          href="#resultado"
          className="card sticky bottom-[calc(min(5rem,84px)+env(safe-area-inset-bottom))] z-10 mt-4 flex items-center justify-between gap-3 !bg-panel px-4 py-2.5 lg:bottom-4 xl:hidden"
        >
          {resumo && ok ? (
            <>
              <span className="shrink-0 whitespace-nowrap">
                <span className="block text-xs text-fg-muted">Preço justo</span>
                <span className="block font-display text-lg font-semibold leading-tight tnum">
                  {resumo.veredicto === "sem-valor" ? (
                    "Nenhum"
                  ) : (
                    <span className="dinheiro">{dinheiro(resumo.justoCents)}</span>
                  )}
                </span>
              </span>
              <span className="ml-auto min-w-0 text-right text-[0.8125rem] leading-snug text-fg-muted">
                <span className="block text-fg">{VEREDICTO[resumo.veredicto]}</span>
                {resumo.diferencaPct !== null && resumo.veredicto !== "sem-valor" ? (
                  <Diferenca pct={resumo.diferencaPct} />
                ) : null}
              </span>
            </>
          ) : (
            <span className="min-w-0 text-[0.8125rem] leading-snug text-fg-muted">
              <span className="block text-fg">{erro ? "Ainda não dá para calcular" : "Preço justo"}</span>
              {erro ? primeiraFrase(erro) : `Ainda ${falta}`}
            </span>
          )}
          <Icone nome="baixo" tamanho={16} className="shrink-0 text-fg-muted" />
        </a>
      </div>

      {/* Ocupa a altura das duas linhas para o painel de dentro poder colar. */}
      <div className="min-w-0 xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:self-stretch">
        <section
          id="resultado"
          aria-labelledby="resultado-titulo"
          className="card scroll-mt-20 p-5 xl:sticky xl:top-6"
        >
          {resumo && ok ? (
            <>
              <Resultado resumo={resumo} ok={ok} precoCents={precoCents} moeda={moeda || null} />
              <div className="mt-5 space-y-1 border-t border-hair2 pt-4">
                <GuardarAvaliacao
                  nome={nome}
                  simbolo={simbolo}
                  racios={
                    contas
                      ? {
                          setor: contas.setor,
                          rocePct: contas.medias.rocePct,
                          margemOperacionalPct: contas.medias.margemOperacionalPct,
                          margemFcfPct: contas.medias.margemFcfPct,
                          crescimentoFcfPct: contas.medias.crescimentoFcfPct,
                        }
                      : null
                  }
                  fcfCents={bilioesParaCents(fcf)}
                  acoes={num(acoes) * 1_000_000_000}
                  dividaLiquidaCents={dividaLiquidaCents}
                  descontoPct={num(desconto)}
                  perpetuoPct={num(perpetuo)}
                  anos={num(anos)}
                  margemPct={num(margem)}
                  precoCents={precoCents}
                  moeda={moeda || null}
                  cenarios={cenarios}
                  notas={notas}
                  aoMudarNotas={setNotas}
                  atrativo={ok.atrativo}
                  etapaAtual={doFunil?.etapa ?? null}
                  valuationId={doFunil?.id ?? null}
                />
                {nome.trim() ? (
                  <Folha
                    botao="Já decidi comprar"
                    titulo="Criar no património"
                    classeDoBotao="btn-ghost w-full"
                  >
                    <PreencherAtivoDoDcf nome={nome} simbolo={simbolo} precoCents={precoCents} moeda={moeda || null} />
                  </Folha>
                ) : null}
              </div>
            </>
          ) : erro ? (
            <>
              <h2 id="resultado-titulo" className="eyebrow">Preço justo por ação</h2>
              <p className="mt-2 font-display text-lg font-semibold tracking-tight">Ainda não dá para calcular</p>
              <p role="alert" className="mt-1.5 text-sm leading-relaxed text-fg-muted">{erro}</p>
            </>
          ) : (
            <>
              <h2 id="resultado-titulo" className="font-display text-lg font-semibold tracking-tight">
                O preço justo aparece aqui
              </h2>
              <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-fg-muted marker:text-fg-faint">
                <li>Escreve o símbolo da empresa e carrega em Buscar contas.</li>
                <li>Se a busca não a encontrar, copia os números do relatório anual.</li>
                <li>Ajusta o crescimento e o risco ao que achas razoável.</li>
              </ol>
              <p className="mt-4 border-t border-hair2 pt-3 text-[0.8125rem] text-fg-muted">
                Para já {falta}
              </p>
            </>
          )}
        </section>
      </div>

      {ok || contas ? (
        <div className="min-w-0 space-y-5">
          {ok ? <Detalhe ok={ok} moeda={moeda || null} /> : null}
          {contas && contas.historico.length > 0 ? <Historial contas={contas} /> : null}

          {/* O historial responde a "o que é que esta empresa fez"; as séries
              respondem a "para onde é que cada indicador está a ir". */}
          {contas && (contas.historico.length >= 2 || contas.trimestral.length >= 2) ? (
            <SeriesFundamentais anual={contas.historico} trimestral={contas.trimestral} />
          ) : null}

          {/* Desenha-se sozinha só quando há com quem comparar. */}
          {contas ? (
            <CompararComSetor contas={contas} anteriores={anteriores} valuationId={doFunil?.id ?? null} />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

const VEREDICTO: Record<Veredicto, string> = {
  dentro: "Dentro do teu preço",
  "sem-folga": "Barata, mas sem a tua margem",
  cara: "Cara para o que vale",
  "sem-preco": "Falta a cotação",
  "sem-valor": "A dívida vale mais do que a empresa",
};

/** A primeira frase de uma explicação, para onde só cabe uma linha. */
function primeiraFrase(t: string): string {
  return `${t.split(/[.:](?:\s|$)/)[0]}.`;
}

function Diferenca({ pct }: { pct: number }) {
  if (pct === 0) return <>igual à cotação</>;
  return (
    <>
      <span className={`font-mono tnum ${pct > 0 ? "text-credit" : "text-debt"}`}>{pctTxt(Math.abs(pct))}</span>{" "}
      {pct > 0 ? "acima" : "abaixo"} da cotação
    </>
  );
}

/** A conclusão: quanto vale, a quanto está, e o que isso quer dizer. */
function Resultado({
  resumo: r,
  ok,
  precoCents,
  moeda,
}: {
  resumo: ReturnType<typeof resumirAvaliacao>;
  ok: AvaliacaoPonderada;
  precoCents: number | null;
  moeda: string | null;
}) {
  const compra = <strong className="dinheiro font-medium text-fg">{formatNaMoeda(ok.precoPonderadoCents, moeda)}</strong>;
  const margem = `margem de ${pctTxt(ok.margemPct)}`;

  return (
    <>
      <h2 id="resultado-titulo" className="eyebrow">Preço justo por ação</h2>
      {r.veredicto === "sem-valor" ? (
        <p className="mt-1 font-display text-2xl font-semibold tracking-tight">Nenhum</p>
      ) : (
        <>
          <p className="mt-1 font-display text-4xl font-semibold tracking-tight tnum">
            <span className="dinheiro">{formatNaMoeda(r.justoCents, moeda)}</span>
          </p>
          <p className="mt-1 text-[0.8125rem] leading-snug text-fg-muted">
            {r.diferencaPct !== null ? (
              <>
                <Diferenca pct={r.diferencaPct} />
                {precoCents !== null ? (
                  <> de <span className="dinheiro">{formatNaMoeda(precoCents, moeda)}</span></>
                ) : null}
                .{" "}
              </>
            ) : null}
            Entre <span className="dinheiro">{formatNaMoeda(r.menorCents, moeda)}</span> e{" "}
            <span className="dinheiro">{formatNaMoeda(r.maiorCents, moeda)}</span>, conforme o cenário.
          </p>
        </>
      )}

      <div className="mt-4 rounded-inner bg-marca/10 px-4 py-3">
        <p className="font-medium text-fg">{VEREDICTO[r.veredicto]}</p>
        <p className="mt-1 text-sm leading-relaxed text-fg-muted">
          {r.veredicto === "sem-valor" ? (
            <>Com estes números, paga a dívida, não sobra nada para quem tem ações. Confirma a dívida e a caixa.</>
          ) : r.veredicto === "sem-preco" ? (
            <>
              Com a tua {margem}, compravas até {compra}. Escreve a cotação para saberes se está cara
              ou barata.
            </>
          ) : r.veredicto === "dentro" ? (
            <>
              Com a tua {margem}, compras até {compra}, e hoje custa menos do que isso. Só é verdade se
              os pressupostos o forem.
            </>
          ) : (
            <>
              Com a tua {margem}, compras até {compra}.
              {r.faltaDescerPct !== null ? (
                <>
                  {" "}
                  A cotação tem de descer{" "}
                  <strong className="font-medium text-fg">{pctTxt(r.faltaDescerPct)}</strong> para lá
                  chegar.
                </>
              ) : null}
            </>
          )}
        </p>
      </div>

      {moeda ? null : (
        <p className="mt-3 text-xs leading-snug text-warn">Falta dizer a moeda destes valores.</p>
      )}
      <p className="mt-3 text-xs leading-snug text-fg-faint">
        Não é aconselhamento financeiro. Um ponto a mais na taxa de desconto muda este valor em
        dezenas de por cento.
      </p>
    </>
  );
}

/** A conta por trás: cada cenário, e o central ano a ano para se conferir. */
function Detalhe({ ok, moeda }: { ok: AvaliacaoPonderada; moeda: string | null }) {
  const central = ok.cenarios.find((c) => c.id === "medio");
  const mM = (cents: number) => (cents / 100 / 1_000_000_000).toFixed(3).replace(".", ",");
  return (
    <section className="card p-5">
      <h2 className="font-display text-lg font-semibold tracking-tight">De onde vem o preço justo</h2>
      <p className="mt-1 text-[0.8125rem] leading-snug text-fg-muted">
        É a média dos três cenários, com o peso que deste a cada um.
      </p>
      <ul className="mt-2 divide-y divide-hair2">
        {ok.cenarios.map((c) => (
          <li key={c.id} className="flex items-baseline justify-between gap-3 py-2.5">
            <span className="min-w-0">
              <span className="block text-sm text-fg">{c.label}</span>
              <span className="block text-xs text-fg-faint">{pctTxt(c.probabilidadePct)} de probabilidade</span>
            </span>
            <span className="shrink-0 text-right">
              <span className="block font-mono text-sm tnum text-fg">
                <span className="dinheiro">{formatNaMoeda(c.valorPorAcaoCents, moeda)}</span>
              </span>
              <span className="block text-xs text-fg-muted">
                com margem, <span className="dinheiro font-mono tnum">{formatNaMoeda(c.comMargemCents, moeda)}</span>
              </span>
            </span>
          </li>
        ))}
      </ul>

      {central ? (
        <>
          <p
            className={`mt-2 text-[0.8125rem] leading-snug ${
              central.resultado.pesoDoTerminalPct >= 75 ? "text-warn" : "text-fg-muted"
            }`}
          >
            {central.resultado.pesoDoTerminalPct}% do valor vem do que acontece depois dos anos
            projetados.
            {central.resultado.pesoDoTerminalPct >= 75
              ? " Acima de três quartos, o resultado depende sobretudo do crescimento perpétuo que assumiste."
              : ""}
          </p>
          <ComoSeCalcula titulo="Ver o cenário central ano a ano" className="mt-1">
            <p>
              Cada fluxo vale menos hoje do que no ano em que chega, e é a taxa de desconto que diz
              quanto. Valores em milhares de milhões{moeda ? ` de ${moeda}` : ""}.
            </p>
            <div className="scroll-x">
              <table className="w-full text-[0.8125rem]">
                <thead>
                  <tr className="text-right text-xs">
                    <th className="pb-1.5 text-left font-normal">Ano</th>
                    <th className="pb-1.5 pl-2 font-normal">Cresce</th>
                    <th className="pb-1.5 pl-2 font-normal">Fluxo</th>
                    <th className="pb-1.5 pl-2 font-normal">Vale hoje</th>
                  </tr>
                </thead>
                <tbody className="font-mono tnum">
                  {central.resultado.anos.map((a) => (
                    <tr key={a.ano}>
                      <td className="py-0.5 text-left">{a.ano}</td>
                      <td className="py-0.5 pl-2 text-right">{pctTxt(a.crescimentoPct)}</td>
                      <td className="py-0.5 pl-2 text-right"><span className="dinheiro">{mM(a.fcfCents)}</span></td>
                      <td className="py-0.5 pl-2 text-right text-fg"><span className="dinheiro">{mM(a.presenteCents)}</span></td>
                    </tr>
                  ))}
                  <tr className="border-t border-hair2">
                    <td className="py-1 text-left font-sans" colSpan={3}>Tudo o que vem depois</td>
                    <td className="py-1 pl-2 text-right text-fg"><span className="dinheiro">{mM(central.resultado.terminalCents)}</span></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </ComoSeCalcula>
        </>
      ) : null}
    </section>
  );
}

/**
 * O historial, que é o que separa uma avaliação de um palpite com aritmética.
 *
 * **Existe para se olhar para a coluna, não para a célula.** Uma margem
 * operacional de 32% não diz nada; 22 → 26 → 32 diz que a empresa está a ganhar
 * escala, e 40 → 36 → 32 diz o contrário com o mesmo número no fim. É por isso
 * que os anos ficam lado a lado e a média fica ao lado deles.
 *
 * O ROCE vem primeiro de propósito: é o rácio que melhor separa uma boa empresa
 * de uma empresa grande, e é o que o crescimento perpétuo lá em cima está
 * implicitamente a assumir que se mantém para sempre.
 */
function Historial({ contas }: { contas: Fundamentais }) {
  const h = contas.historico;
  const p = (v: number | null) => (v === null ? "-" : `${String(v).replace(".", ",")}%`);
  const r = (v: number | null) => (v === null ? "-" : String(v).replace(".", ","));

  const linhas: { titulo: string; valores: string[]; media: string; forte?: boolean }[] = [
    {
      titulo: "ROCE",
      valores: h.map((a) => p(a.rocePct)),
      media: p(contas.medias.rocePct),
      forte: true,
    },
    { titulo: "Margem bruta", valores: h.map((a) => p(a.margemBrutaPct)), media: "-" },
    {
      titulo: "Margem operacional",
      valores: h.map((a) => p(a.margemOperacionalPct)),
      media: p(contas.medias.margemOperacionalPct),
    },
    {
      titulo: "Margem líquida",
      valores: h.map((a) => p(a.margemLiquidaPct)),
      media: p(contas.medias.margemLiquidaPct),
    },
    { titulo: "ROE", valores: h.map((a) => p(a.roePct)), media: "-" },
    {
      titulo: "Dívida / capital próprio",
      valores: h.map((a) => p(a.dividaSobreCapitalPct)),
      media: "-",
    },
    { titulo: "Liquidez corrente", valores: h.map((a) => r(a.liquidezCorrente)), media: "-" },
    { titulo: "Receita (mM)", valores: h.map((a) => r(a.receitaBilioes)), media: "-" },
    {
      titulo: "Fluxo livre (mM)",
      valores: h.map((a) => r(a.fcfBilioes)),
      media: "-",
      forte: true,
    },
    {
      titulo: "Margem do fluxo livre",
      valores: h.map((a) => p(a.margemFcfPct)),
      media: p(contas.medias.margemFcfPct),
    },
  ];

  const datas = contas.datas;
  const temDatas = datas.resultados || datas.dividendo || datas.exDividendo;

  return (
    <section className="card p-5">
      <h2 className="font-display text-lg font-semibold tracking-tight">O que a empresa fez até aqui</h2>
      <p className="mb-3 mt-1 text-[0.8125rem] leading-snug text-fg-muted">
        Serve para julgar o crescimento que assumiste. Olha para o caminho, não só para o último ano.
        {contas.moedaRelato ? ` Os valores estão em ${contas.moedaRelato}, como a empresa os apresenta.` : ""}
      </p>

      <HistoricoGrafico historico={h} />

      <details className="mt-3">
        <summary className="cursor-pointer py-1.5 text-[0.8125rem] text-fg-muted hover:text-fg">
          Ver os números todos
        </summary>
        <div className="scroll-x mt-3">
        <table className="w-full min-w-[30rem] text-sm">
          <thead>
            <tr className="text-right text-xs text-fg-muted">
              <th className="pb-2 text-left font-normal" />
              {h.map((a) => (
                <th key={a.ano} className="pb-2 font-normal">
                  {a.ano}
                </th>
              ))}
              <th className="pb-2 pl-3 font-normal">Média</th>
            </tr>
          </thead>
          <tbody className="font-mono tnum">
            {linhas.map((l) => (
              <tr key={l.titulo}>
                <td
                  className={`py-0.5 pr-3 text-left font-sans text-xs ${l.forte ? "text-fg" : "text-fg-muted"}`}
                >
                  {l.titulo}
                </td>
                {l.valores.map((v, i) => (
                  <td key={i} className={`py-0.5 text-right ${l.forte ? "text-fg" : "text-fg-muted"}`}>
                    {v}
                  </td>
                ))}
                <td className="py-0.5 pl-3 text-right text-fg-muted">{l.media}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </details>

      {contas.emFalta.length > 0 ? (
        <p className="mt-3 text-xs leading-snug text-fg-faint">
          A fonte não trouxe {contas.emFalta.join(", ")}. Onde está um traço não há
          dado, não é zero.
        </p>
      ) : null}

      {temDatas ? (
        <div className="mt-4 border-t border-hair2 pt-3">
          <p className="text-xs text-fg-muted">
            {datas.resultados ? (
              <>
                Próximos resultados a{" "}
                <span className="text-fg">
                  {new Date(`${datas.resultados}T00:00:00Z`).toLocaleDateString("pt-PT")}
                </span>
                .{" "}
              </>
            ) : null}
            {datas.exDividendo ? (
              <>
                Data-ex do dividendo a{" "}
                <span className="text-fg">
                  {new Date(`${datas.exDividendo}T00:00:00Z`).toLocaleDateString("pt-PT")}
                </span>
                .{" "}
              </>
            ) : null}
            {datas.dividendo ? (
              <>
                Pagamento a{" "}
                <span className="text-fg">
                  {new Date(`${datas.dividendo}T00:00:00Z`).toLocaleDateString("pt-PT")}
                </span>
                .
              </>
            ) : null}
          </p>
        </div>
      ) : null}
    </section>
  );
}

const LABEL: Record<CenarioId, string> = {
  baixo: "Pessimista",
  medio: "Central",
  alto: "Otimista",
};

function Grupo({
  titulo,
  pergunta,
  children,
}: {
  titulo: string;
  pergunta: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-4 p-5" aria-label={titulo}>
      <div>
        <h2 className="font-display text-lg font-semibold tracking-tight">{titulo}</h2>
        <p className="text-[0.8125rem] text-fg-muted">{pergunta}</p>
      </div>
      {children}
    </section>
  );
}

/** O que quase ninguém mexe, recolhido mas com os valores à vista. */
function Avancados({ resumo, children }: { resumo: string; children: React.ReactNode }) {
  return (
    <details className="group/av">
      <summary className="flex min-h-[2.5rem] cursor-pointer list-none flex-wrap items-center gap-x-1.5 text-[0.8125rem] text-fg-muted hover:text-fg">
        <Icone nome="seta" tamanho={14} className="shrink-0 transition-transform group-open/av:rotate-90" />
        Ajustes avançados
        <span className="text-fg-faint">({resumo})</span>
      </summary>
      <div className="pt-2">{children}</div>
    </details>
  );
}

/**
 * Um número numa grelha.
 *
 * O que se está a escrever fica guardado como texto: convertido a cada tecla,
 * "7," voltava a ser "7" e "-" desaparecia, e não se conseguia escrever 7,5 nem
 * um crescimento negativo.
 */
function CampoTabela({
  nome,
  valor,
  onChange,
}: {
  /** Linha e coluna, por palavras: numa grelha de campos o olho vê, o leitor não. */
  nome: string;
  valor: number;
  onChange: (v: number) => void;
}) {
  const [escrito, setEscrito] = useState(() => txt(valor));
  // Mudou por fora (a busca preencheu): o texto antigo já não conta.
  const emDia = Object.is(num(escrito), valor);
  return (
    <span className="relative block min-w-0">
      <input
        aria-label={nome}
        inputMode="text"
        value={emDia ? escrito : txt(valor)}
        onChange={(e) => {
          setEscrito(e.target.value);
          onChange(num(e.target.value));
        }}
        className="input pr-7"
      />
      <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-fg-faint">
        %
      </span>
    </span>
  );
}

function Campo({
  id,
  label,
  valor,
  onChange,
  placeholder,
  unidade,
  moeda,
  ajuda,
  texto,
}: {
  id: string;
  label: string;
  valor: string;
  onChange: (v: string) => void;
  placeholder?: string;
  unidade?: string;
  /** Junta-se à unidade, quando o valor é dinheiro. */
  moeda?: string;
  /** O que o termo quer dizer, em linguagem comum. */
  ajuda?: string;
  /** É um nome e não um número. */
  texto?: boolean;
}) {
  return (
    <div className="min-w-0">
      <label className="label" htmlFor={id}>
        {label}
        {unidade ? <span className="sr-only"> ({unidade === "mM" ? "em milhares de milhões" : unidade}{moeda ? ` de ${moeda}` : ""})</span> : null}
      </label>
      <span className="relative block">
        <input
          id={id}
          value={valor}
          inputMode={texto ? undefined : "decimal"}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          aria-describedby={ajuda ? `${id}-ajuda` : undefined}
          className={`input ${moeda ? "pr-20" : unidade ? "pr-12" : ""}`}
        />
        {unidade ? (
          <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-xs text-fg-faint">
            {unidade}
            {moeda ? ` ${moeda}` : ""}
          </span>
        ) : null}
      </span>
      {ajuda ? (
        <p id={`${id}-ajuda`} className="mt-1.5 text-xs leading-snug text-fg-faint">
          {ajuda}
        </p>
      ) : null}
    </div>
  );
}
