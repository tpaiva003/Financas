/**
 * Os ajudantes que mais do que uma área das Server Actions usa.
 *
 * **Este ficheiro não tem `"use server"`, e não pode passar a ter.** Tudo o que
 * um ficheiro `"use server"` exporta fica a ser um endereço público que
 * qualquer pessoa pode chamar; aqui só vivem ajudantes, que confiam em quem os
 * chama ter já verificado a sessão e o ambiente. Só corre no servidor: um
 * componente de cliente não o importa.
 */

import { normalizeAmount, normalizeMoney } from "@/lib/form-helpers";
import { getRepository } from "@/lib/data";
import { captureNetWorthSnapshot } from "@/lib/services/networth-history-service";
import { estimarValoresDeImoveis } from "@/lib/services/imovel-service";
import {
  hojeEmPortugal,
  validateSplit,
  type Split,
  checkLimit,
  type SpacePlan,
  buildNetWorth,
  comPosicaoDeHoje,
} from "@/lib/domain";

interface SplitChoice {
  kind: "shared" | "personal";
  splitType: "EQUAL" | "PERCENT" | "SOLE";
  percentA?: number;
  soleMemberId?: string;
}

/** Constrói a divisão a partir dos dados do formulário. */
export function buildSplit(
  data: SplitChoice,
  memberIds: string[],
  amountCents: number,
): { split: Split } | { error: string } {
  if (data.kind !== "shared") return { split: { type: "EQUAL" } };

  if (data.splitType === "SOLE") {
    const sole = data.soleMemberId ?? "";
    if (!memberIds.includes(sole)) return { error: "Escolhe de quem é a despesa." };
    const weights: Record<string, number> = {};
    for (const id of memberIds) weights[id] = id === sole ? 100 : 0;
    return { split: { type: "PERCENT", weights } };
  }

  if (data.splitType === "PERCENT" && memberIds.length === 2) {
    const pa = data.percentA ?? 50;
    const split: Split = { type: "PERCENT", weights: { [memberIds[0]!]: pa, [memberIds[1]!]: 100 - pa } };
    const v = validateSplit(split, memberIds, amountCents);
    if (!v.ok) return { error: v.error ?? "Divisão inválida." };
    return { split };
  }

  return { split: { type: "EQUAL" } };
}

/**
 * A categoria é mesmo deste ambiente (ou uma das padrão)?
 *
 * Um id vindo do formulário não é prova de nada, e a chave estrangeira só
 * confirma que a categoria existe algures. Devolve a mensagem a mostrar quando
 * não serve, e `null` quando serve. Sem categoria também serve.
 */
export async function categoriaInvalida(
  spaceId: string,
  categoryId: string | null | undefined,
): Promise<string | null> {
  if (!categoryId) return null;
  const categorias = await getRepository().listCategories(spaceId);
  return categorias.some((c) => c.id === categoryId) ? null : "Categoria inválida.";
}

/**
 * O ambiente ainda tem espaço para mais um?
 *
 * Existe porque o registo é aberto: sem tectos, a app passava a ser alojamento
 * gratuito de dados financeiros de desconhecidos, com o custo e as obrigações de
 * RGPD que isso traz. Os ambientes de quem foi convidado à mão são `full` e nunca
 * passam por aqui.
 *
 * Devolve a mensagem a mostrar quando não cabe, e `null` quando cabe. **Nunca
 * apaga nada**: um tecto impede de criar mais, não faz desaparecer o que já lá
 * está.
 */
export async function semEspaco(
  spaceId: string,
  plan: SpacePlan | undefined,
  kind: "expenses" | "assets" | "members",
): Promise<string | null> {
  if ((plan ?? "free") === "full") return null;
  /**
   * **Um erro na contagem fecha, não abre.** O `catch(() => 0)` transformava
   * um soluço da base de dados em "este ambiente está vazio" e desligava o
   * tecto do plano free exatamente no pedido em que menos se sabia o estado.
   * A mensagem é de tentativa falhada e não a do limite: dizer "atingiste o
   * tecto" a quem não atingiu era mentir com ar de regra.
   */
  let atuais: number;
  try {
    atuais = await getRepository().countInSpace(spaceId, kind);
  } catch {
    return "Não deu para confirmar o espaço disponível. Tenta outra vez.";
  }
  const check = checkLimit(kind, atuais, "free");
  return check.allowed ? null : check.message;
}

/** Número europeu ("1.234,56") para número simples. Null se vazio. */
export function parseNumber(raw: unknown): number | null {
  const s = String(normalizeAmount(String(raw ?? "")) ?? "").trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** O mesmo, para um total em dinheiro: "1.500" são mil e quinhentos. */
export function parseMoney(raw: unknown): number | null {
  return parseNumber(normalizeMoney(String(raw ?? "")));
}

/**
 * Gravar a fotografia do património depois de um movimento.
 *
 * **Porquê aqui e não só na visita.** A fotografia é uma por dia. Se só se
 * gravasse ao abrir o `/patrimonio`, o gráfico tinha a resolução das visitas e
 * não a dos movimentos: registar uma compra e não abrir a página deixava o dia
 * de fora, e o salto aparecia depois todo junto no dia em que se abrisse.
 *
 * É idempotente — o mesmo dia é sempre a mesma linha — e falha calada: ninguém
 * fica sem registar um movimento porque a fotografia não deu.
 */
export async function fotografarDepoisDoMovimento(spaceId: string): Promise<void> {
  try {
    const repo = getRepository();
    const hoje = hojeEmPortugal();
    const [stored, trades, splits] = await Promise.all([
      repo.listAssets(spaceId),
      repo.listAssetTrades(spaceId),
      repo.listAssetSplits(spaceId),
    ]);
    // A página grava esta mesma linha do dia, por isso a conta tem de ser a
    // mesma: desdobramentos aplicados, e o imóvel sem valor escrito ao preço da
    // zona. Sem isso, registar um movimento tirava a casa do gráfico.
    const estimados = await estimarValoresDeImoveis(stored, hoje).catch(() => new Map());
    const assets = comPosicaoDeHoje(stored, trades, splits).map((a) => {
      const estimado = estimados.get(a.id);
      return estimado && (a.valueCents ?? null) === null
        ? { ...a, valueCents: estimado.valueCents }
        : a;
    });
    await captureNetWorthSnapshot(spaceId, buildNetWorth(assets), hoje);
  } catch {
    // Ver o cabeçalho.
  }
}
