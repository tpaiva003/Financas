"use server";

import { getSpaceContext } from "@/lib/space";
import { ESCRITA_CONGELADA } from "@/lib/congelamento";
import { getRepository } from "@/lib/data";
import {
  conversar,
  conversaAvailable,
  limparHistorico,
  type MensagemConversa,
} from "@/lib/services/conversa-service";
import { getNetWorthHistory } from "@/lib/services/networth-history-service";
import { getSpaceBalance } from "@/lib/services/balance-service";
import {
  type SituacaoOutroAmbiente,
  buildNetWorth,
  buildNetWorthSeries,
  buildSituacao,
  buildCreditoPlano,
  parseCreditTerms,
  derivePosition,
} from "@/lib/domain";
import type { ActionState } from "./_tipos";

export interface ConversaState extends ActionState {
  /** A conversa toda, para a página a voltar a mostrar. */
  mensagens?: MensagemConversa[];
}

/**
 * Uma pergunta sobre a própria situação financeira.
 *
 * **Os números vão calculados.** O resumo é montado aqui a partir do que a app
 * já sabe somar — património, dívidas com taxa e prestação, média de despesa,
 * rendimento, evolução — e é isso que o modelo recebe. Ele discute; não calcula.
 *
 * **A conversa não fica guardada.** Vive no ecrã e vai e volta em cada pedido.
 * Uma tabela de conversas sobre dinheiro é uma responsabilidade que esta app não
 * precisa de ter, e o valor de a guardar é pequeno.
 */
export async function conversarAction(
  _prev: ConversaState,
  formData: FormData,
): Promise<ConversaState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Não tens permissão para isto." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };
  if (!conversaAvailable()) return { error: "A conversa assistida não está configurada." };

  const pergunta = String(formData.get("pergunta") ?? "").trim();
  if (!pergunta) return { error: "Escreve uma pergunta." };

  let anteriores: unknown[] = [];
  try {
    const bruto = JSON.parse(String(formData.get("historico") ?? "[]"));
    if (Array.isArray(bruto)) anteriores = bruto;
  } catch {
    // Histórico ilegível: começa-se de novo em vez de rebentar.
  }
  const historico = [...limparHistorico(anteriores), { role: "user" as const, content: pergunta }];

  // A página é só para o modelo poder falar do que a pessoa tem à frente.
  // Vem do cliente, por isso é cortada e nunca usada para decidir nada.
  const pagina = String(formData.get("pagina") ?? "").trim().slice(0, 80) || null;

  const situacao = await buildSituacaoDoAmbiente(ctx, pagina);
  const r = await conversar(situacao, historico);
  if (r.problem || !r.reply) {
    return { error: r.problem ?? "Não consegui responder.", mensagens: historico };
  }

  return { ok: true, mensagens: [...historico, { role: "assistant", content: r.reply }] };
}

/** Quantas categorias entram no resumo. As maiores; o resto é ruído. */
const CATEGORIAS_NO_RESUMO = 8;

/**
 * O resumo da situação, montado do que a app já sabe.
 *
 * Tudo aqui sai de funções com testes. O que **não** entra: as notas dos bens
 * (texto livre, onde cabe o que alguém escreveu sem pensar que sairia daqui),
 * os nomes das pessoas e as despesas uma a uma. O extrato não sai deste
 * servidor.
 */
async function buildSituacaoDoAmbiente(
  ctx: Awaited<ReturnType<typeof getSpaceContext>>,
  pagina: string | null,
) {
  const spaceId = ctx.space.id;
  const viewerId = ctx.viewerMemberId;
  const repo = getRepository();
  const [stored, trades, expenses, incomes, categories, historico, saldo] = await Promise.all([
    repo.listAssets(spaceId).catch(() => []),
    repo.listAssetTrades(spaceId).catch(() => []),
    repo.listExpenses({ spaceId, viewerId }).catch(() => []),
    repo.listIncome(spaceId).catch(() => []),
    repo.listCategories(spaceId).catch(() => []),
    getNetWorthHistory(spaceId),
    // Metade desta app é despesa partilhada. Um chat sobre "a minha situação"
    // que não saiba responder a "quem me deve o quê?" não serve para nada.
    // Só os plenos, como no ecrã do saldo: com os outros a contar, a divisão
    // igual repartia-se por mais gente e o chat dizia um saldo que não existe.
    getSpaceBalance(spaceId, ctx.fullMembers, viewerId).catch(() => null),
  ]);

  const tradesByAsset = new Map<string, typeof trades>();
  for (const t of trades) {
    tradesByAsset.set(t.assetId, [...(tradesByAsset.get(t.assetId) ?? []), t]);
  }
  const assets = stored.map((a) => {
    const d = derivePosition(a, tradesByAsset.get(a.id) ?? []);
    return d.derived ? { ...a, quantity: d.quantity, unitCostCents: d.unitCostCents } : a;
  });
  const net = buildNetWorth(assets);
  const today = new Date().toISOString().slice(0, 10);

  // Despesa por mês e por categoria. Médias sobre os meses COM movimento: um
  // mês sem despesas registadas quase nunca é um mês sem despesas.
  const porMesTotal = new Map<string, number>();
  const porCategoria = new Map<string, number>();
  for (const e of expenses) {
    if (e.status !== "confirmed" || e.deletedAt) continue;
    const ym = e.transactionDate.slice(0, 7);
    porMesTotal.set(ym, (porMesTotal.get(ym) ?? 0) + e.amountCents);
    const cat = e.categoryId ?? "";
    porCategoria.set(cat, (porCategoria.get(cat) ?? 0) + e.amountCents);
  }
  const meses = porMesTotal.size;
  const monthlyExpenseCents =
    meses > 0
      ? Math.round([...porMesTotal.values()].reduce((a, b) => a + b, 0) / meses)
      : null;

  const nomeCategoria = new Map(categories.map((c) => [c.id, c.name]));
  const categorias =
    meses > 0
      ? [...porCategoria.entries()]
          .map(([id, cents]) => ({
            label: nomeCategoria.get(id) ?? "Sem categoria",
            monthlyCents: Math.round(cents / meses),
          }))
          .sort((a, b) => b.monthlyCents - a.monthlyCents)
          .slice(0, CATEGORIAS_NO_RESUMO)
      : [];

  // Rendimento: o que se recebe por mês, dos registos recorrentes. Os pontuais
  // ficam de fora — um prémio de um ano não é rendimento mensal.
  const recorrentes = incomes.filter((i) => i.recurring);
  const monthlyIncomeCents =
    recorrentes.length > 0 ? recorrentes.reduce((s, i) => s + i.amountCents, 0) : null;

  const dividas = net.assets
    .filter((a) => a.kind === "divida")
    .map((a) => {
      const stored0 = stored.find((s) => s.id === a.id) ?? null;
      const terms = parseCreditTerms(stored0?.creditTerms);
      const plano = terms
        ? buildCreditoPlano({
            balanceCents: a.currentValueCents,
            startDate: today,
            maturityDate: stored0?.maturityDate,
            periods: terms.periods,
            indexanteRates: terms.indexanteRates,
          })
        : null;
      return {
        label: a.name,
        balanceCents: a.currentValueCents,
        monthlyPaymentCents: plano?.currentPaymentCents ?? a.monthlyPaymentCents ?? null,
        annualRatePct: plano?.tramos[0]?.annualRatePct ?? a.interestRatePct ?? null,
        nextChangeOn: plano?.nextChangeOn ?? null,
        nextPaymentCents: plano?.nextPaymentCents ?? null,
      };
    });

  const nomeMembro = new Map(ctx.members.map((m) => [m.id, m.name]));
  const saldos = saldo
    ? Object.entries(saldo.balance.netByUser).map(([id, cents]) => ({
        nome: nomeMembro.get(id) ?? "alguém",
        netCents: Number(cents) || 0,
      }))
    : [];
  const acertos = saldo
    ? saldo.transfers.map((t) => ({
        de: nomeMembro.get(t.fromUserId) ?? "alguém",
        para: nomeMembro.get(t.toUserId) ?? "alguém",
        cents: t.amountCents,
      }))
    : [];

  const serie = buildNetWorthSeries(historico);
  const primeiro = serie.points[0];
  const ultimo = serie.points.at(-1);

  const outrosAmbientes = await resumoDosOutrosAmbientes(ctx);

  return buildSituacao({
    assetsCents: net.totalAssetsCents,
    debtsCents: net.totalLiabilitiesCents,
    byKind: net.byKind.map((k) => ({ label: k.label, totalCents: k.totalCents })),
    dividas,
    monthlyExpenseCents,
    monthlyIncomeCents,
    categorias,
    investmentCostCents: net.investmentCostCents,
    investmentGainCents: net.investmentCostCents > 0 ? net.investmentGainCents : null,
    saldos,
    acertos,
    pagina,
    ambiente: ctx.space.name,
    outrosAmbientes,
    historico:
      serie.changeCents !== null && primeiro && ultimo
        ? {
            dePeriodo: primeiro.label,
            aPeriodo: ultimo.label,
            changeCents: serie.changeCents,
            changePct: serie.changePct,
          }
        : null,
  });
}

/** Quantos outros ambientes entram no resumo. Ver `resumoDosOutrosAmbientes`. */
const MAX_OUTROS_AMBIENTES = 6;

/**
 * Os outros ambientes a que a pessoa tem acesso, em resumo.
 *
 * **Porque é que isto existe.** A app é multi-ambiente e o chat só via o que
 * estava aberto. Perguntar "tenho dívidas?" com a casa noutro separador dava
 * "não" — uma frase falsa dita com toda a confiança, que é o pior modo de falha
 * que esta app conhece.
 *
 * **Porquê só o essencial.** Carregar tudo de todos multiplicava o tempo de
 * resposta pelo número de ambientes, e a pergunta que atravessa ambientes é
 * quase sempre de totais: quanto tenho ao todo, onde é que devo, onde é que me
 * devem. O detalhe vive no ambiente respetivo, e o modelo é instruído a dizer
 * onde se abre.
 *
 * Cada leitura falha para o lado de não dizer nada daquele ambiente. Um resumo
 * a menos é um resumo a menos; um resumo a zeros por a leitura ter falhado
 * seria o modelo a afirmar que ali não há nada.
 */
async function resumoDosOutrosAmbientes(
  ctx: Awaited<ReturnType<typeof getSpaceContext>>,
): Promise<SituacaoOutroAmbiente[]> {
  const outros = ctx.spaces.filter((s) => s.id !== ctx.space.id).slice(0, MAX_OUTROS_AMBIENTES);
  if (outros.length === 0) return [];

  const repo = getRepository();
  const resumos = await Promise.all(
    outros.map(async (espaco) => {
      try {
        // O papel é o que a pessoa tem LÁ, não o do ambiente aberto. Quem só
        // submete não vê o património nem o saldo desse ambiente em ecrã
        // nenhum, e o resumo não pode ser a porta por onde os fica a saber.
        const membros = await repo.listMembers(espaco.id);
        const eu = membros.find((m) => m.linkedUserId === ctx.user.id);
        if (!eu || eu.role === "submitter") return null;

        const [bens, movimentos] = await Promise.all([
          repo.listAssets(espaco.id),
          repo.listAssetTrades(espaco.id),
        ]);
        const porBem = new Map<string, typeof movimentos>();
        for (const t of movimentos) {
          porBem.set(t.assetId, [...(porBem.get(t.assetId) ?? []), t]);
        }
        const comPosicao = bens.map((a) => {
          const d = derivePosition(a, porBem.get(a.id) ?? []);
          return d.derived ? { ...a, quantity: d.quantity, unitCostCents: d.unitCostCents } : a;
        });
        const n = buildNetWorth(comPosicao);

        // O saldo desta pessoa naquele ambiente.
        const cheios = membros.filter((m) => (m.role ?? "full") !== "submitter");
        const saldo = await getSpaceBalance(espaco.id, cheios, eu.id).catch(() => null);
        const meuSaldoCents = saldo ? Number(saldo.balance.netByUser[eu.id] ?? 0) : null;

        return {
          nome: espaco.name,
          netCents: n.netCents,
          debtsCents: n.totalLiabilitiesCents,
          meuSaldoCents,
        };
      } catch {
        // Ver o cabeçalho: calar um ambiente é melhor do que o dar a zeros.
        return null;
      }
    }),
  );

  return resumos.filter((r): r is SituacaoOutroAmbiente => r !== null);
}
