"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSpaceContext } from "@/lib/space";
import { porqueNaoGravou } from "@/lib/form-helpers";
import { ESCRITA_CONGELADA } from "@/lib/congelamento";
import { getRepository } from "@/lib/data";
import {
  hojeEmPortugal,
  toCents,
  normalizeSymbol,
  INDEXANTES,
  type CreditTerms,
  type Indexante,
  type IndexanteRates,
  type PeriodoTipo,
  type RatePeriod,
  assinatura,
  primeiroMovimento,
} from "@/lib/domain";
import { fotografarDepoisDoMovimento, parseMoney, parseNumber, semEspaco } from "./_partilhado";
import type { ActionState } from "./_tipos";

// ---- Património: bens, investimentos e dívidas ----------------------------

const ASSET_KINDS = ["conta", "investimento", "imovel", "outro", "divida"] as const;

/**
 * Os períodos de taxa de um crédito, lidos do formulário.
 *
 * Vêm em campos repetidos (`periodStart`, `periodKind`, …), que o `getAll`
 * devolve como listas paralelas — é o que permite acrescentar e tirar linhas no
 * cliente sem inventar um formato próprio.
 *
 * Uma linha sem data é descartada em silêncio, porque é o que a linha vazia que
 * ficou por preencher significa. O que **não** se faz é preencher os buracos: um
 * período variável sem indexante fica sem indexante, e mais à frente o
 * `buildCreditoPlano` recusa-se a calcular e diz porquê. Escolher aqui uma taxa
 * por alguém seria pôr um número com ar de resposta no meio de um plano.
 */
function creditTermsFromForm(formData: FormData): CreditTerms | null {
  const datas = formData.getAll("periodStart").map((v) => String(v).trim());
  const tipos = formData.getAll("periodKind").map((v) => String(v).trim());
  const taxas = formData.getAll("periodRate");
  const indexantes = formData.getAll("periodIndexante").map((v) => String(v).trim());
  const spreads = formData.getAll("periodSpread");

  const periods: RatePeriod[] = [];
  for (let i = 0; i < datas.length; i++) {
    const startsOn = datas[i] ?? "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startsOn)) continue;
    const kind: PeriodoTipo = tipos[i] === "variavel" ? "variavel" : "fixa";
    const indexante = indexantes[i];
    periods.push({
      startsOn,
      kind,
      ratePct: kind === "fixa" ? parseNumber(taxas[i]) : null,
      indexante:
        kind === "variavel" && indexante && indexante in INDEXANTES
          ? (indexante as Indexante)
          : null,
      spreadPct: kind === "variavel" ? parseNumber(spreads[i]) : null,
    });
  }
  if (periods.length === 0) return null;

  const indexanteRates: IndexanteRates = {};
  for (const chave of Object.keys(INDEXANTES) as Indexante[]) {
    const v = parseNumber(formData.get(`indexanteRate-${chave}`));
    if (v !== null) indexanteRates[chave] = v;
  }

  return { periods, indexanteRates };
}


export async function saveAssetAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };

  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "Dá-lhe um nome." };
  const rawKind = String(formData.get("kind") ?? "outro");
  const kind = (ASSET_KINDS as readonly string[]).includes(rawKind)
    ? (rawKind as (typeof ASSET_KINDS)[number])
    : "outro";

  const quantity = parseNumber(formData.get("quantity"));
  const unitCost = parseNumber(formData.get("unitCost"));
  const unitPrice = parseNumber(formData.get("unitPrice"));
  const value = parseMoney(formData.get("value"));

  const id = String(formData.get("id") ?? "").trim();

  /**
   * Um investimento com movimentos não recebe unidades pelo formulário.
   *
   * A posição desse ativo sai dos movimentos (ver `derivePosition`), por isso
   * escrever "200 unidades" aqui não mudava nada — e um campo que se preenche,
   * se grava e não faz efeito nenhum é pior do que um campo que não existe. O
   * formulário deixa de os mostrar; isto é a outra metade da mesma decisão.
   */
  const temMovimentos =
    id && kind === "investimento"
      ? (await getRepository().listAssetTrades(ctx.space.id, id).catch(() => [])).length > 0
      : false;

  if (kind === "investimento" && !temMovimentos) {
    if (quantity === null || quantity <= 0) return { error: "Indica quantas unidades tens." };
    if (unitCost === null || unitCost < 0) return { error: "Indica o preço de compra por unidade." };
  } else if (kind !== "investimento" && value === null && kind !== "imovel") {
    return { error: "Indica o valor." };
  } else if (kind === "imovel" && value === null && parseMoney(formData.get("purchasePrice")) === null) {
    // Num imóvel, o valor de hoje é estimado a partir do que custou. Um dos
    // dois tem de existir, senão não há por onde começar.
    return { error: "Indica quanto custou, ou o valor de hoje." };
  }

  // Taxa e plano de amortização. A taxa serve os dois lados: num depósito diz
  // o que rende, numa dívida diz o que custa. A prestação e o prazo só fazem
  // sentido em dívidas, e guardam-se apenas aí para não ficarem valores
  // órfãos numa conta à ordem.
  const rate = parseNumber(formData.get("interestRatePct"));
  const monthlyPayment = parseMoney(formData.get("monthlyPayment"));
  const term = parseNumber(formData.get("termMonths"));
  const rawRateKind = String(formData.get("rateKind") ?? "").trim();
  const isDebt = kind === "divida";
  const maturity = String(formData.get("maturityDate") ?? "").trim();
  const creditTerms = isDebt ? creditTermsFromForm(formData) : null;

  /**
   * A quota deste ambiente no bem.
   *
   * Fora do intervalo, ou em branco, vale "tudo" — nunca zero. Um bem que
   * passasse a valer zero por um campo mal preenchido desaparecia do património
   * sem dizer nada, e um património a menos não levanta suspeitas como um erro
   * levanta.
   */
  const rawQuota = parseNumber(formData.get("ownershipPct"));
  const ownershipPct =
    rawQuota !== null && rawQuota > 0 && rawQuota < 100 ? rawQuota : null;
  const rawCoOwner = String(formData.get("coOwnerMemberId") ?? "").trim();

  /**
   * Imóvel: área, concelho e preço de referência por m².
   *
   * O preço de referência **não substitui** o valor: fica ao lado dele, e a
   * estimativa é mostrada como estimativa. A mediana do concelho não sabe se a
   * casa é num último andar com vista ou num rés do chão para as traseiras.
   */
  const isImovel = kind === "imovel";
  const rawArea = parseNumber(formData.get("areaM2"));
  const rawPrecoM2 = parseMoney(formData.get("priceRefEurM2"));
  const rawCompra = parseMoney(formData.get("purchasePrice"));
  const rawObras = parseMoney(formData.get("works"));

  /**
   * A compra que dá origem a um investimento novo.
   *
   * Quem escreve "100 unidades a 12 €" está a dizer que comprou 100 unidades a
   * 12 €, e isso é um movimento com data. Ver `primeiroMovimento`.
   */
  const movimentoInicial =
    !id && kind === "investimento"
      ? primeiroMovimento({
          quantity,
          unitCostCents: unitCost !== null ? toCents(unitCost) : null,
          purchasedAt: String(formData.get("purchasedAt") ?? ""),
          hoje: hojeEmPortugal(),
        })
      : null;

  const patch = {
    spaceId: ctx.space.id,
    name: name.slice(0, 120),
    kind,
    /**
     * As unidades escritas no bem, quando são elas que valem.
     *
     * Três casos, e é por isso que isto não é uma linha só: um investimento com
     * movimentos não as recebe do formulário (ficam como estão, por fora do
     * patch); um investimento novo que gerou a sua compra fica com elas a
     * `null`, porque a posição passa a sair do movimento e ter as duas coisas
     * escritas era ter duas versões da mesma verdade; o resto continua como
     * sempre foi.
     */
    ...(temMovimentos
      ? {}
      : movimentoInicial
        ? { quantity: null, unitCostCents: null }
        : {
            quantity: kind === "investimento" ? quantity : null,
            unitCostCents:
              kind === "investimento" && unitCost !== null ? toCents(unitCost) : null,
          }),
    // Preço atual é opcional: sem ele não inventamos valorização.
    unitPriceCents: kind === "investimento" && unitPrice !== null ? toCents(unitPrice) : null,
    valueCents: kind === "investimento" ? null : value !== null ? toCents(Math.abs(value)) : null,
    purchasedAt: String(formData.get("purchasedAt") ?? "").trim() || null,
    notes: String(formData.get("notes") ?? "").trim().slice(0, 300) || null,
    interestRatePct: rate !== null && rate >= 0 ? rate : null,
    monthlyPaymentCents:
      isDebt && monthlyPayment !== null && monthlyPayment > 0
        ? toCents(Math.abs(monthlyPayment))
        : null,
    termMonths: isDebt && term !== null && term > 0 ? Math.round(term) : null,
    rateKind: rawRateKind === "fixa" || rawRateKind === "variavel" ? rawRateKind : null,
    maturityDate: isDebt && /^\d{4}-\d{2}-\d{2}$/.test(maturity) ? maturity : null,
    creditTerms,
    ownershipPct,
    // Só vale se for mesmo alguém deste ambiente: um id vindo do formulário não
    // é prova de nada, e apontar para fora do ambiente seria uma fuga.
    coOwnerMemberId:
      rawCoOwner && ctx.members.some((m) => m.id === rawCoOwner) ? rawCoOwner : null,
    areaM2: isImovel && rawArea !== null && rawArea > 0 ? rawArea : null,
    location: isImovel ? String(formData.get("location") ?? "").trim().slice(0, 120) || null : null,
    priceRefCents:
      isImovel && rawPrecoM2 !== null && rawPrecoM2 > 0 ? toCents(rawPrecoM2) : null,
    priceRefSource: isImovel
      ? String(formData.get("priceRefSource") ?? "").trim().slice(0, 120) || null
      : null,
    priceRefGeocod: isImovel
      ? String(formData.get("priceRefGeocod") ?? "").trim().slice(0, 40) || null
      : null,
    purchasePriceCents:
      isImovel && rawCompra !== null && rawCompra > 0 ? toCents(rawCompra) : null,
    worksCents: isImovel && rawObras !== null && rawObras > 0 ? toCents(rawObras) : null,
    symbol:
      kind === "investimento"
        ? normalizeSymbol(String(formData.get("symbol") ?? ""))
        : null,
    /**
     * Que bem é que este crédito financia.
     *
     * Só nas dívidas: num bem o campo não existe e não pode entrar por um
     * formulário adulterado. O id é confrontado com os bens do ambiente mais
     * abaixo — um id vindo do formulário não é prova de nada.
     */
    financesAssetId:
      kind === "divida" ? String(formData.get("financesAssetId") ?? "").trim() || null : null,
    /**
     * O montante contratado, só nas dívidas.
     *
     * **Não substitui o `value`**, que continua a ser o que falta pagar. Serve
     * para a app poder calcular o segundo a partir do primeiro quando ninguém o
     * souber de cabeça — e a escolha de o usar é de quem preenche, num botão.
     * Ver `capital-em-divida.ts`.
     */
    contractedAmountCents:
      kind === "divida"
        ? (() => {
            const v = parseMoney(formData.get("contractedAmount"));
            return v === null ? null : toCents(v);
          })()
        : null,
  };

  // O bem financiado tem de ser mesmo deste ambiente, e não pode ser o próprio
  // crédito: um bem a financiar-se a si mesmo dava um líquido a zero com ar de
  // conta feita.
  if (patch.financesAssetId) {
    const doAmbiente = await getRepository().listAssets(ctx.space.id).catch(() => []);
    const alvo = doAmbiente.find((a) => a.id === patch.financesAssetId);
    if (!alvo || alvo.kind === "divida" || alvo.id === String(formData.get("id") ?? "").trim()) {
      patch.financesAssetId = null;
    }
  }

  // Só a criação conta para o tecto: editar um bem que já existe nunca pode ser
  // travado por um limite, senão ficava lá preso sem se poder corrigir.
  if (!id) {
    const cheio = await semEspaco(ctx.space.id, ctx.space.plan, "assets");
    if (cheio) return { error: cheio };
  }
  try {
    if (id) {
      await getRepository().updateAsset(id, ctx.space.id, patch);
    } else {
      const criado = await getRepository().createAsset({ ...patch, createdBy: ctx.user.id });

      if (movimentoInicial) {
        /**
         * A compra que dá origem ao investimento.
         *
         * **Se ela não sair, o ativo não pode ficar sem posição.** O bem já
         * está gravado com as unidades a `null` — à espera do movimento — e um
         * erro aqui deixava na carteira uma linha a valer zero, escrita pela
         * app e não por ninguém. Nesse caso escreve-se a posição à mão, que é
         * exactamente o que a app fazia antes de isto existir.
         */
        try {
          await getRepository().createAssetTrade({
            spaceId: ctx.space.id,
            assetId: criado.id,
            date: movimentoInicial.date,
            kind: "compra",
            quantity: movimentoInicial.quantity,
            unitPriceCents: movimentoInicial.unitPriceCents,
            amountCents: movimentoInicial.amountCents,
            notes: null,
            createdBy: ctx.user.id,
          });
        } catch {
          await getRepository()
            .updateAsset(criado.id, ctx.space.id, {
              quantity: movimentoInicial.quantity,
              unitCostCents: movimentoInicial.unitPriceCents,
            })
            .catch(() => {});
        }
      }
    }
  } catch (e) {
    return { error: porqueNaoGravou(e) };
  }

  await fotografarDepoisDoMovimento(ctx.space.id);
  revalidatePath("/patrimonio");
  return {
    ok: true,
    message: id
      ? "Atualizado."
      : movimentoInicial
        ? `${name} adicionado, com a compra registada.`
        : `${name} adicionado.`,
  };
}

/**
 * Apagar um investimento inteiro, a partir da ficha dele.
 *
 * **Porque é que isto teve de existir.** Os investimentos são desenhados em
 * cartões (`InvestmentGrid`) e não na linha que traz o "Remover" — e a ficha do
 * ativo só tinha o "Remover" de cada MOVIMENTO. Resultado: um investimento
 * criado por engano **não se conseguia apagar em lado nenhum**. Com movimentos,
 * ainda se lá chegava pelo caminho de apagar o último; sem movimentos, que é o
 * caso de quem se enganou a registar, não havia nada em que carregar.
 *
 * **Apaga os movimentos primeiro, de propósito.** A base de dados leva-os
 * atrás por cascata, mas fazê-lo aqui é dizer em código o que se está a
 * destruir — e é o que faz o comportamento ser o mesmo com Supabase e com o
 * repositório de mentira, em vez de depender de uma chave estrangeira que este
 * ficheiro não vê.
 *
 * **Diz o que aconteceu.** A remoção antiga engolia os erros e a página
 * recarregava igual, o que faz uma remoção falhada parecer uma remoção feita —
 * o mesmo engano que a consola de contas já tinha aprendido a não repetir.
 */
export async function removerInvestimentoAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };

  const id = String(formData.get("id") ?? "").trim();
  if (!id) return { error: "Falta o investimento." };

  const repo = getRepository();
  // O bem tem de ser mesmo deste ambiente: um id vindo de um formulário não é
  // prova de nada, e tudo aqui corre com a chave de serviço, que ignora o RLS.
  const bem = (await repo.listAssets(ctx.space.id).catch(() => [])).find((a) => a.id === id);
  if (!bem) return { error: "Esse investimento não é deste ambiente." };

  try {
    for (const m of await repo.listAssetTrades(ctx.space.id, id)) {
      await repo.deleteAssetTrade(m.id, ctx.space.id);
    }
    await repo.deleteAsset(id, ctx.space.id);
  } catch (e) {
    return { error: porqueNaoGravou(e) };
  }

  await fotografarDepoisDoMovimento(ctx.space.id);
  revalidatePath("/patrimonio");
  // A ficha deixou de existir: ficar nela dava um 404 a seguir a uma ação que
  // correu bem.
  redirect("/patrimonio/ativos");
}

export async function deleteAssetAction(formData: FormData): Promise<void> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return;
  if (ctx.congelado) return;
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await getRepository().deleteAsset(id, ctx.space.id).catch(() => {});
  await fotografarDepoisDoMovimento(ctx.space.id);
  revalidatePath("/patrimonio");
}

/** Só o preço atual, para atualizar cotações depressa sem abrir o formulário. */
export async function updateAssetPriceAction(formData: FormData): Promise<void> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return;
  if (ctx.congelado) return;
  const id = String(formData.get("id") ?? "");
  const price = parseNumber(formData.get("unitPrice"));
  if (!id) return;
  await getRepository()
    .updateAsset(id, ctx.space.id, {
      unitPriceCents: price === null ? null : toCents(price),
    })
    .catch(() => {});
  revalidatePath("/patrimonio");
}

/**
 * Mudar um bem de posição na lista, dentro do seu tipo.
 *
 * **Porquê à mão e não por valor.** A lista vinha por ordem de criação, que numa
 * carteira importada é a ordem do ficheiro da corretora — não quer dizer nada.
 * Ordenar por valor também não serve: a ordem por que se olha para as coisas é a
 * de quem olha, e muda de pessoa para pessoa.
 *
 * **A ordem é por tipo.** Trocar um imóvel com uma conta bancária não é uma
 * ordenação, é uma mistura: a página agrupa por tipo, e mover atravessando
 * grupos não teria efeito nenhum visível.
 *
 * **A primeira mexida numera o grupo todo.** Enquanto ninguém mexer, tudo fica
 * a `null` e manda a data de criação — que é como sempre esteve, e por isso
 * nenhuma lista já vista muda por causa desta funcionalidade.
 */
export async function moverAtivoAction(formData: FormData): Promise<void> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return;
  if (ctx.congelado) return;

  const id = String(formData.get("id") ?? "").trim();
  const dir = String(formData.get("dir") ?? "");
  if (!id || (dir !== "cima" && dir !== "baixo")) return;

  const repo = getRepository();
  const todos = await repo.listAssets(ctx.space.id).catch(() => []);
  const alvo = todos.find((a) => a.id === id);
  if (!alvo) return;

  // Só o grupo do mesmo tipo, na ordem em que está a ser mostrado.
  const grupo = todos.filter((a) => a.kind === alvo.kind);
  const i = grupo.findIndex((a) => a.id === id);
  const j = dir === "cima" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= grupo.length) return;

  const nova = [...grupo];
  nova[i] = grupo[j]!;
  nova[j] = grupo[i]!;

  // Numera o grupo todo: é uma escrita por bem, mas só de cada vez que alguém
  // arruma a lista, e deixa a ordem explícita em vez de dependente de empates.
  await Promise.all(
    nova.map((a, k) =>
      a.sortOrder === k
        ? Promise.resolve()
        : repo.updateAsset(a.id, ctx.space.id, { sortOrder: k }).catch(() => {}),
    ),
  );

  revalidatePath("/patrimonio");
}

// ---- Investimentos duplicados ----------------------------------------------

/**
 * Juntar dois registos do mesmo investimento num só.
 *
 * **O que faz:** move os movimentos e os anexos do registo a remover para o que
 * fica, e só depois apaga o que ficou vazio. Por esta ordem, e não pela
 * contrária: se a remoção corresse primeiro e a mudança falhasse a meio, os
 * movimentos ficavam presos a um investimento que já não existe — invisíveis no
 * ecrã e a contar na mesma para o dinheiro que entrou.
 *
 * **Não apaga um movimento que seja.** Um registo duplicado é um erro de
 * catalogação, não um erro de dinheiro: as compras aconteceram todas. Se depois
 * de juntos houver dois movimentos iguais, isso é dito e fica para alguém
 * decidir — apagar um por dedução própria é apagar uma compra a sério que por
 * acaso se parece com outra.
 *
 * **Os dois ids são confrontados com o ambiente antes de se tocar em nada.** Um
 * id vindo de um formulário não é prova de nada, e tudo aqui corre com a chave
 * de serviço, que ignora o RLS.
 */
export async function fundirAtivosAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };

  const manterId = String(formData.get("manterId") ?? "").trim();
  const removerId = String(formData.get("removerId") ?? "").trim();
  if (!manterId || !removerId) return { error: "Faltam os investimentos a juntar." };
  if (manterId === removerId) return { error: "São o mesmo registo." };

  const repo = getRepository();
  const bens = await repo.listAssets(ctx.space.id).catch(() => []);
  const manter = bens.find((a) => a.id === manterId);
  const remover = bens.find((a) => a.id === removerId);
  if (!manter || !remover) return { error: "Investimento inválido." };

  // Só o que o detetor propôs: o mesmo símbolo. Sem isto, um formulário
  // adulterado juntava dois investimentos que não têm nada a ver um com o outro
  // — e não há como voltar atrás.
  const a = manter.symbol?.trim().toLowerCase();
  const b = remover.symbol?.trim().toLowerCase();
  if (!a || !b || a !== b) {
    return { error: "Só junto registos com o mesmo símbolo. Estes não têm." };
  }

  const doRemovido = await repo.listAssetTrades(ctx.space.id, removerId).catch(() => []);
  let movidos = 0;
  for (const t of doRemovido) {
    try {
      await repo.updateAssetTrade(t.id, ctx.space.id, { assetId: manterId });
      movidos += 1;
    } catch (e) {
      // Parar a meio deixa metade dos movimentos de cada lado, mas os dois
      // registos continuam a existir e nada se perdeu. Continuar às cegas e
      // apagar o registo no fim é que perdia.
      return {
        error: `${porqueNaoGravou(e, "o movimento")} Movi ${movidos} de ${doRemovido.length}; os dois registos continuam lá.`,
      };
    }
  }

  // Os anexos ANTES de apagar, e não depois: a coluna tem `on delete cascade`,
  // por isso apagar o registo primeiro levava com ele os documentos que alguém
  // carregou. Uma arrumação de catálogo não pode destruir ficheiros.
  let anexos = 0;
  try {
    anexos = await repo.moveAssetAttachments(removerId, manterId, ctx.space.id);
  } catch (e) {
    return {
      error: `${porqueNaoGravou(e, "os anexos")} Os movimentos já passaram; os dois registos continuam lá.`,
    };
  }

  try {
    await repo.deleteAsset(removerId, ctx.space.id);
  } catch (e) {
    return { error: porqueNaoGravou(e, "o registo repetido") };
  }

  await fotografarDepoisDoMovimento(ctx.space.id);
  revalidatePath("/patrimonio");
  revalidatePath("/patrimonio/ativos");

  // Movimentos iguais depois de juntos: diz-se, não se apaga.
  const juntos = await repo.listAssetTrades(ctx.space.id, manterId).catch(() => []);
  const vistas = new Set<string>();
  let repetidos = 0;
  for (const t of juntos) {
    const chave = assinatura(t);
    if (vistas.has(chave)) repetidos += 1;
    else vistas.add(chave);
  }

  const partes = [`${movidos} ${movidos === 1 ? "movimento passou" : "movimentos passaram"} para "${manter.name}".`];
  if (anexos > 0) {
    partes.push(`${anexos} ${anexos === 1 ? "anexo passou" : "anexos passaram"} também.`);
  }
  if (repetidos > 0) {
    partes.push(
      `Atenção: ficaram ${repetidos} ${repetidos === 1 ? "movimento igual a outro" : "movimentos iguais a outros"} no mesmo dia. Não apago nenhum: confere se são mesmo repetidos ou duas compras a sério.`,
    );
  }
  return { ok: true, message: partes.join(" ") };
}
