"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { getSpaceContext } from "@/lib/space";
import { porqueNaoGravou } from "@/lib/form-helpers";
import { ESCRITA_CONGELADA } from "@/lib/congelamento";
import { getRepository } from "@/lib/data";
import { buscarFundamentais } from "@/lib/services/fundamentais-service";
import { descobrirMarcas } from "@/lib/services/marca-service";
import { fetchReferenceRate } from "@/lib/services/fx-rate";
import { colunaInexistente } from "@/lib/data/tabela-inexistente";
import {
  hojeEmPortugal,
  avaliarCenarios,
  lerCenarios,
  etapaValida,
  etapaSugerida,
  ETAPA_LABEL,
  lerMoeda,
  moedasBatem,
  taxaCruzada,
} from "@/lib/domain";
import type { CambioDasContas, CenarioDcf, Fundamentais } from "@/lib/domain";
import { parseNumber } from "./_partilhado";
import type { ActionState } from "./_tipos";

/**
 * O domínio da marca para UMA empresa do funil, contra um prazo.
 *
 * É a mesma máquina dos investimentos — tabela de gestoras, depois o modelo,
 * depois a verificação do ícone — chamada na hora em que a empresa entra no
 * funil, para o logo aparecer sozinho: o campo manual saiu. Corre contra um
 * prazo porque apontar uma empresa é um gesto rápido e um logo não vale dez
 * segundos de espera; o que não chegar a tempo fica para o «Pôr logos».
 */
async function marcaComPrazo(nome: string): Promise<string | null> {
  const prazo = new Promise<never[]>((res) => setTimeout(() => res([]), 6_000));
  const encontradas = await Promise.race([descobrirMarcas([nome]).catch(() => []), prazo]);
  return encontradas[0]?.dominio ?? null;
}

/**
 * Descobrir e gravar a marca das empresas do funil que ainda não a têm.
 *
 * O par do `descobrirMarcasAction` dos investimentos, com as mesmas regras:
 * aplica sem perguntar (um logo errado vê-se e apaga-se), e diz sempre quantos
 * ficaram de fora.
 */
export async function descobrirMarcasFunilAction(
  _prev: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };

  const repo = getRepository();
  const linhas = (await repo.listValuations(ctx.space.id).catch(() => [])).filter(
    (v) => !v.logoDomain,
  );
  if (linhas.length === 0) return { ok: true, message: "Todas já têm marca." };

  // Nomes distintos: a mesma empresa com dois estudos é UMA pergunta ao modelo.
  const nomes = [...new Set(linhas.map((v) => v.name))];
  const encontradas = await descobrirMarcas(nomes).catch(() => []);
  const porNome = new Map(encontradas.map((m) => [m.nome, m.dominio]));

  let gravadas = 0;
  for (const linha of linhas) {
    const dominio = porNome.get(linha.name);
    if (!dominio) continue;
    try {
      await repo.updateValuation(linha.id, ctx.space.id, { logoDomain: dominio });
      gravadas += 1;
    } catch (e) {
      return { error: porqueNaoGravou(e, "a marca") };
    }
  }

  revalidatePath("/patrimonio/avaliacoes");
  const faltam = linhas.length - gravadas;
  return {
    ok: true,
    message:
      faltam > 0
        ? `${gravadas} de ${linhas.length} com logo. ${faltam} sem marca reconhecível: essas ficam com as iniciais.`
        : `${gravadas} com logo.`,
  };
}

// ---- Fundamentais de uma empresa --------------------------------------------

export interface FundamentaisState extends ActionState {
  simbolo?: string | null;
  dados?: Fundamentais | null;
  /** O câmbio das contas para a moeda da cotação, quando são diferentes. */
  cambio?: CambioDasContas | null;
}

/**
 * O câmbio para pôr as contas na moeda da cotação, ou `null`.
 *
 * As duas taxas são pedidas ao BCE por euro. Se faltar uma, não há câmbio: o
 * formulário fica por preencher em vez de levar uma taxa inventada.
 */
async function cambioDasContas(d: Fundamentais): Promise<CambioDasContas | null> {
  const { moedaRelato: de, moedaCotacao: para } = d;
  if (!de || !para || moedasBatem(d)) return null;
  const porEuro = (m: string) =>
    m === "EUR" ? Promise.resolve({ rate: 1, date: null }) : fetchReferenceRate(m);
  const [a, b] = await Promise.all([porEuro(de), porEuro(para)]);
  const taxa = a && b ? taxaCruzada(a.rate, b.rate) : null;
  const data = a?.date ?? b?.date;
  return taxa !== null && data ? { de, para, taxa, data } : null;
}

/**
 * Ir buscar as contas de uma empresa para a calculadora de avaliação.
 *
 * **Não grava nada.** É um preenchimento de formulário: os campos aparecem
 * escritos e continuam todos editáveis, porque o número que a fonte dá é um
 * ponto de partida e não uma verdade. O fluxo de caixa livre dos últimos doze
 * meses de uma empresa cíclica é uma péssima base para dez anos de projeção, e
 * quem está a avaliar sabe disso melhor do que a app.
 *
 * Não toca no património nem no ambiente, por isso não revalida caminho nenhum.
 */
export async function buscarFundamentaisAction(
  _prev: FundamentaisState,
  formData: FormData,
): Promise<FundamentaisState> {
  // Continua a exigir sessão: é uma chamada a uma fonte externa feita a partir
  // do servidor, e sem sessão seria um proxy aberto para quem passasse.
  await requireUser();

  const simbolo = String(formData.get("symbol") ?? "").trim();
  if (!simbolo) return { error: "Escreve o símbolo primeiro." };

  const r = await buscarFundamentais(simbolo);
  if (!r.dados) {
    return { error: r.problem ?? "Não consegui obter as contas desta empresa." };
  }
  return {
    ok: true,
    simbolo: r.simbolo,
    dados: r.dados,
    cambio: await cambioDasContas(r.dados),
    message: r.dados.emFalta.length
      ? `Preenchi o que veio. Faltou ${r.dados.emFalta.join(", ")}: escreve à mão.`
      : "Preenchido com os dados do Yahoo Finance. Confere antes de decidir.",
  };
}

// ---- Avaliações -------------------------------------------------------------

/**
 * Guardar um estudo de avaliação no funil.
 *
 * **O servidor refaz a conta.** O formulário manda os pressupostos e não o
 * resultado: aceitar o número que o browser calculou permitia gravar um preço
 * ponderado que não sai dos pressupostos ao lado dele, e o estudo passava a
 * mentir sobre si próprio para sempre — sem nada, nem no ecrã nem na base de
 * dados, a denunciá-lo.
 *
 * **Guarda o resultado, e não só os pressupostos.** Recalcular na leitura
 * parecia mais limpo e tinha uma consequência séria: no dia em que a fórmula
 * mudasse, um valor que já serviu de base a uma compra mudava de opinião
 * retroactivamente. Ver a migração 0037.
 */
/**
 * Os rácios que o formulário traz da busca de dados.
 *
 * Devolve **só os campos que vieram mesmo**: um campo vazio fica de fora e não
 * chega ao `update`, para um estudo refeito à mão não apagar os rácios que a
 * fonte já tinha dado. Um número que não se lê é ausência, nunca zero — um ROCE
 * de zero por cento é uma afirmação sobre a empresa e não é esta a fazê-la.
 */
function lerRaciosDoFormulario(formData: FormData): {
  sector?: string | null;
  rocePct?: number | null;
  margemOperacionalPct?: number | null;
  margemFcfPct?: number | null;
  crescimentoFcfPct?: number | null;
} {
  const numero = (campo: string): number | undefined => {
    const bruto = String(formData.get(campo) ?? "").trim();
    if (!bruto) return undefined;
    const n = Number(bruto.replace(",", "."));
    return Number.isFinite(n) ? n : undefined;
  };
  const setor = String(formData.get("sector") ?? "").trim();

  return {
    ...(setor ? { sector: setor } : {}),
    ...(numero("rocePct") !== undefined ? { rocePct: numero("rocePct") } : {}),
    ...(numero("margemOperacionalPct") !== undefined
      ? { margemOperacionalPct: numero("margemOperacionalPct") }
      : {}),
    ...(numero("margemFcfPct") !== undefined ? { margemFcfPct: numero("margemFcfPct") } : {}),
    ...(numero("crescimentoFcfPct") !== undefined
      ? { crescimentoFcfPct: numero("crescimentoFcfPct") }
      : {}),
  };
}

export async function guardarAvaliacaoAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };

  const nome = String(formData.get("name") ?? "").trim();
  if (!nome) return { error: "Escreve o nome da empresa antes de guardar." };
  const simboloBruto = String(formData.get("symbol") ?? "").trim();

  const moeda = lerMoeda(formData.get("currency"));
  if (!moeda) return { error: "Escolhe a moeda dos valores antes de guardar." };

  const n = (k: string) => parseNumber(formData.get(k));
  const fcfCents = n("fcfCents");
  const shares = n("shares");
  const netDebtCents = n("netDebtCents");
  const discountPct = n("discountPct");
  const perpetualPct = n("perpetualPct");
  const years = n("years");
  const marginPct = n("marginPct");
  const priceCents = n("priceCents");

  if (
    fcfCents === null ||
    shares === null ||
    netDebtCents === null ||
    discountPct === null ||
    perpetualPct === null ||
    years === null ||
    marginPct === null
  ) {
    return { error: "Faltam pressupostos para guardar este estudo." };
  }

  // Os cenários vêm em JSON e são validados campo a campo — não convertidos.
  let cenarios: CenarioDcf[] | null = null;
  try {
    cenarios = lerCenarios(JSON.parse(String(formData.get("scenarios") ?? "null")));
  } catch {
    cenarios = null;
  }
  if (!cenarios) return { error: "Os cenários não vieram inteiros. Recarrega a página." };

  const avaliacao = avaliarCenarios({
    base: {
      fcfCents: Math.round(fcfCents),
      crescimentoPerpetuoPct: perpetualPct,
      descontoPct: discountPct,
      anos: Math.round(years),
      anosPrimeiraFase: Math.ceil(years / 2),
      dividaLiquidaCents: Math.round(netDebtCents),
      acoes: shares,
      precoAtualCents: priceCents === null ? null : Math.round(priceCents),
    },
    cenarios,
    margemPct: marginPct,
  });
  if ("erro" in avaliacao) return { error: avaliacao.erro };

  const etapaBruta = String(formData.get("stage") ?? "");
  const etapa = etapaValida(etapaBruta) ? etapaBruta : etapaSugerida(avaliacao.ok.atrativo);

  const hoje = hojeEmPortugal();
  const estudo = {
    fcfCents: Math.round(fcfCents),
    shares,
    netDebtCents: Math.round(netDebtCents),
    discountPct,
    perpetualPct,
    years: Math.round(years),
    marginPct,
    scenarios: cenarios,
    weightedPriceCents: avaliacao.ok.precoPonderadoCents,
    priceAtStudyCents: priceCents === null ? null : Math.round(priceCents),
    upsidePct: avaliacao.ok.upsidePonderadoPct,
    valuedAt: hoje,
    currency: moeda,
    /**
     * Os rácios que a busca de dados trouxe, congelados com o estudo.
     *
     * Passavam pelo ecrã e eram deitados fora com a página. Guardados, cada
     * estudo novo passa a poder comparar-se com os anteriores do mesmo setor —
     * que é a única comparação setorial que esta app pode fazer sem inventar
     * médias que não existem em fonte gratuita nenhuma.
     *
     * `undefined` quando não vieram: um estudo escrito à mão não apaga o que a
     * fonte já tinha dado numa passagem anterior.
     */
    ...lerRaciosDoFormulario(formData),
  };

  const repo = getRepository();
  const notas = String(formData.get("notes") ?? "").trim() || null;

  /**
   * Vinha do funil? Então escreve-se os números na linha que já lá está.
   *
   * Sem isto, estudar uma empresa que se tinha apontado criava um segundo
   * cartão da mesma empresa e o primeiro ficava marcado como substituído — a
   * app a duplicar o que o utilizador acabou de fazer o trabalho de ligar. O id
   * é confrontado com o ambiente antes de se escrever nele.
   */
  const doFunil = String(formData.get("valuationId") ?? "").trim();
  if (doFunil) {
    const existente = (await repo.listValuations(ctx.space.id).catch(() => [])).find(
      (v) => v.id === doFunil,
    );
    if (!existente) return { error: "Essa entrada do funil já não existe." };
    // Uma linha ainda sem logo é uma segunda oportunidade de o descobrir.
    const marcaNova = existente.logoDomain ? null : await marcaComPrazo(nome);
    try {
      await repo.setValuationEstudo(doFunil, ctx.space.id, estudo);
      await repo.updateValuation(doFunil, ctx.space.id, {
        stage: etapa,
        name: nome,
        symbol: simboloBruto ? simboloBruto.toLowerCase() : null,
        // As notas do ecrã só substituem as do funil quando há mesmo alguma
        // coisa escrita: um campo em branco não apaga o que lá estava.
        ...(notas ? { notes: notas } : {}),
        ...(marcaNova ? { logoDomain: marcaNova } : {}),
      });
    } catch (e) {
      return { error: porqueNaoGravou(e, "a avaliação") };
    }
    revalidatePath("/patrimonio/avaliacoes");
    return {
      ok: true,
      message: `Estudo gravado em "${nome}", na etapa "${ETAPA_LABEL[etapa]}".`,
    };
  }

  try {
    await repo.createValuation({
      spaceId: ctx.space.id,
      symbol: simboloBruto ? simboloBruto.toLowerCase() : null,
      name: nome,
      stage: etapa,
      studyDate: hoje,
      notes: notas,
      logoDomain: await marcaComPrazo(nome),
      estudo,
      createdBy: ctx.user.id,
    });
  } catch (e) {
    return { error: porqueNaoGravou(e, "a avaliação") };
  }

  revalidatePath("/patrimonio/avaliacoes");
  return {
    ok: true,
    message: `Estudo guardado em "${ETAPA_LABEL[etapa]}". Fica com os pressupostos de hoje: reavaliar cria um novo.`,
  };
}

/**
 * Apontar uma empresa no funil, antes de haver estudo nenhum.
 *
 * **É o passo mais barato do processo e era o único que a app não suportava.**
 * O funil servia só de arquivo de estudos: uma empresa só lá entrava depois de
 * alguém ter feito um DCF completo — quando o que se faz primeiro é o oposto,
 * apontar um nome e voltar a ele mais tarde.
 */
export async function criarAvaliacaoAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };

  const nome = String(formData.get("name") ?? "").trim();
  if (!nome) return { error: "Escreve o nome da empresa." };

  const simbolo = String(formData.get("symbol") ?? "").trim().toLowerCase() || null;

  // A data pode ser escolhida: quem aponta uma empresa hoje pode estar a
  // registar uma decisão de há um mês, e a data manda na ordem do funil.
  const dataBruta = String(formData.get("studyDate") ?? "").trim();
  const data = /^\d{4}-\d{2}-\d{2}$/.test(dataBruta)
    ? dataBruta
    : hojeEmPortugal();

  const etapaBruta = String(formData.get("stage") ?? "");
  const etapa = etapaValida(etapaBruta) ? etapaBruta : "radar";

  // O logo descobre-se sozinho, como nos investimentos — o campo manual saiu.
  // Sem marca reconhecível ficam as iniciais, e o «Pôr logos» tenta mais tarde.
  const logoDomain = await marcaComPrazo(nome);

  try {
    await getRepository().createValuation({
      spaceId: ctx.space.id,
      symbol: simbolo,
      name: nome,
      stage: etapa,
      studyDate: data,
      notes: String(formData.get("notes") ?? "").trim() || null,
      logoDomain,
      // Sem estudo: é uma empresa apontada, não um DCF.
      estudo: null,
      createdBy: ctx.user.id,
    });
  } catch (e) {
    return { error: porqueNaoGravou(e, "a empresa") };
  }

  revalidatePath("/patrimonio/avaliacoes");
  return { ok: true, message: `"${nome}" ficou em "${ETAPA_LABEL[etapa]}".` };
}

/** Corrigir o que está escrito num cartão do funil: nome, símbolo, notas. */
export async function editarAvaliacaoAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };

  const id = String(formData.get("id") ?? "").trim();
  if (!id) return { error: "Faltou a avaliação." };

  // O id é confrontado com o ambiente antes de se escrever nele: um id vindo do
  // formulário não é prova de nada, e tudo aqui corre com a chave de serviço.
  const existente = (await getRepository().listValuations(ctx.space.id).catch(() => [])).find(
    (v) => v.id === id,
  );
  if (!existente) return { error: "Essa avaliação já não existe." };

  // O logo já não se edita à mão: descobre-se sozinho (na criação e no
  // «Pôr logos»), e um logo errado corrige-se por lá — não por um campo que
  // pedia um domínio a quem só queria emendar uma nota.
  const patch: { name?: string; symbol?: string | null; notes?: string | null } = {};

  const nome = String(formData.get("name") ?? "").trim();
  if (nome) patch.name = nome;

  if (formData.has("symbol")) {
    const s = String(formData.get("symbol") ?? "").trim().toLowerCase();
    patch.symbol = s || null;
  }
  if (formData.has("notes")) {
    patch.notes = String(formData.get("notes") ?? "").trim() || null;
  }

  try {
    await getRepository().updateValuation(id, ctx.space.id, patch);
  } catch (e) {
    return { error: porqueNaoGravou(e, "a avaliação") };
  }

  revalidatePath("/patrimonio/avaliacoes");
  return { ok: true, message: "Guardado." };
}

/**
 * Dizer em que moeda está um estudo antigo.
 *
 * **Só serve para o que está por confirmar.** Num estudo que já tem moeda, mudar
 * a etiqueta sem mexer nos números transformava dólares em euros.
 */
export async function confirmarMoedaAvaliacaoAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };

  const id = String(formData.get("id") ?? "").trim();
  const moeda = lerMoeda(formData.get("currency"));
  if (!moeda) return { error: "Escolhe a moeda." };

  const existente = (await getRepository().listValuations(ctx.space.id).catch(() => [])).find(
    (v) => v.id === id,
  );
  if (!existente) return { error: "Essa avaliação já não existe." };
  if (existente.currency) {
    return { error: `Este estudo já está em ${existente.currency}. Para mudar, refaz o estudo.` };
  }

  try {
    await getRepository().updateValuation(id, ctx.space.id, { currency: moeda });
  } catch (e) {
    if (e instanceof Error && colunaInexistente(e, "currency")) {
      return { error: "Ainda não dá para guardar a moeda: falta correr a migração 0049 na base de dados." };
    }
    return { error: porqueNaoGravou(e, "a moeda") };
  }
  revalidatePath("/patrimonio/avaliacoes");
  return { ok: true, message: `Valores em ${moeda}.` };
}

export async function mudarEtapaAvaliacaoAction(formData: FormData): Promise<void> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return;
  if (ctx.congelado) return;

  const id = String(formData.get("id") ?? "").trim();
  const etapa = String(formData.get("stage") ?? "");
  if (!id || !etapaValida(etapa)) return;

  // O ambiente vai na escrita: um id vindo do formulário não é prova de nada.
  await getRepository().updateValuation(id, ctx.space.id, { stage: etapa }).catch(() => {});
  revalidatePath("/patrimonio/avaliacoes");
}

export async function apagarAvaliacaoAction(formData: FormData): Promise<void> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return;
  if (ctx.congelado) return;

  const id = String(formData.get("id") ?? "").trim();
  if (!id) return;
  await getRepository().deleteValuation(id, ctx.space.id).catch(() => {});
  revalidatePath("/patrimonio/avaliacoes");
}
