"use server";

import { quantos } from "@/lib/texto";
import { revalidatePath } from "next/cache";
import { getSpaceContext } from "@/lib/space";
import { ESCRITA_CONGELADA } from "@/lib/congelamento";
import { getRepository } from "@/lib/data";
import { buildBrokerPreview, type BrokerPreview } from "@/lib/services/broker-import";
import { lerPayloadDaCorretora } from "@/lib/import/payload";
import { ativosPorCriar, commitTradesImport } from "@/lib/services/trades-import";
import { recusaPorLimite } from "@/lib/domain";
import type { TradeMapping } from "@/lib/import/trades";
import type { HoldingMapping } from "@/lib/import/holdings";

export interface BrokerState {
  error?: string;
  ok?: boolean;
  message?: string;
  preview?: BrokerPreview;
}

const REPETIR =
  "Podes importar outra vez, aqui ou com o mesmo ficheiro: só entra o que falta e nada fica repetido.";

function num(formData: FormData, name: string, fallback = -1): number {
  const raw = String(formData.get(name) ?? "").trim();
  if (raw === "") return fallback;
  const v = Number(raw);
  return Number.isFinite(v) ? v : fallback;
}

/**
 * Colunas indicadas à mão.
 *
 * O mesmo painel serve os dois tipos de ficheiro: se apontarem uma coluna de
 * datas, é um extrato de movimentos; se não, é uma lista de posições. É a mesma
 * regra que a deteção automática usa, e não fazia sentido serem duas.
 */
function readManual(formData: FormData): {
  trades: TradeMapping | null;
  holdings: HoldingMapping | null;
} {
  if (String(formData.get("manual") ?? "") !== "1") return { trades: null, holdings: null };

  const headerRow = Math.max(0, num(formData, "headerRow", 0));
  const nameCol = num(formData, "nameCol");
  const quantityCol = num(formData, "quantityCol");
  const dateCol = num(formData, "dateCol");
  if (nameCol < 0 || quantityCol < 0) return { trades: null, holdings: null };

  if (dateCol >= 0) {
    return {
      trades: {
        headerRow,
        dateCol,
        nameCol,
        quantityCol,
        priceCol: num(formData, "priceCol"),
        amountCol: num(formData, "amountCol"),
        currencyCol: num(formData, "currencyCol"),
        fxRateCol: num(formData, "fxRateCol"),
        kindCol: num(formData, "kindCol"),
      },
      holdings: null,
    };
  }

  return {
    trades: null,
    holdings: {
      headerRow,
      nameCol,
      quantityCol,
      unitCostCol: num(formData, "unitCostCol"),
      unitPriceCol: num(formData, "priceCol"),
      marketValueCol: num(formData, "amountCol"),
    },
  };
}

export async function previewBrokerAction(
  _prev: BrokerState,
  formData: FormData,
): Promise<BrokerState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };

  const files = formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length === 0) return { error: "Escolhe pelo menos um ficheiro." };
  if (files.length > 10) return { error: "Dez ficheiros de cada vez, no máximo." };

  const manual = readManual(formData);
  try {
    const preview = await buildBrokerPreview({
      spaceId: ctx.space.id,
      files,
      manualTrades: manual.trades,
      manualHoldings: manual.holdings,
    });
    return { preview };
  } catch {
    return { error: "Não consegui processar os ficheiros." };
  }
}

export async function commitBrokerAction(
  _prev: BrokerState,
  formData: FormData,
): Promise<BrokerState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };

  const lido = lerPayloadDaCorretora(formData.get("payload"));
  if ("error" in lido) return lido;
  const payload = lido.dados;
  if (payload.groups.length === 0 && payload.holdings.length === 0) {
    return { error: "Não escolheste nada para importar." };
  }

  const repo = getRepository();

  /**
   * O `existingAssetId` vem do payload do cliente e não é de confiar.
   *
   * Confronta-se com os ativos deste ambiente; um id que não esteja na lista
   * passa a `null`, e o movimento procura o ativo pelo nome ou cria um novo, em
   * vez de escrever no alheio.
   *
   * É também daqui que sai a conta do limite, por isso uma leitura falhada
   * fecha: sem saber o que lá está, não se grava.
   */
  let assets: Awaited<ReturnType<typeof repo.listAssets>>;
  try {
    assets = await repo.listAssets(ctx.space.id);
  } catch {
    return {
      error: "Não deu para confirmar o que já está registado. Não foi importado nada: tenta outra vez.",
    };
  }
  const meus = new Set(assets.map((a) => a.id));
  const groups = payload.groups.map((g) => ({
    ...g,
    existingAssetId: g.existingAssetId && meus.has(g.existingAssetId) ? g.existingAssetId : null,
  }));

  // Os dois tipos de ficheiro contam juntos, e antes da primeira escrita.
  const cheio = recusaPorLimite({
    kind: "assets",
    current: assets.length,
    novos: ativosPorCriar(assets, groups, payload.holdings),
    plan: ctx.space.plan ?? "free",
    onde: ctx.space.name,
  });
  if (cheio) {
    return { error: `${cheio} Não foi importado nada: desliga um ficheiro ou importa menos.` };
  }

  const tpl = payload.saveTemplate;
  if (tpl?.fingerprint && tpl.label.trim()) {
    await repo
      .saveImportTemplate({
        fingerprint: tpl.fingerprint,
        label: tpl.label.trim().slice(0, 60),
        header: tpl.header,
        mapping: tpl.mapping,
        createdBy: ctx.user.id,
      })
      .catch(() => {
        // Guardar o formato é um extra: nunca impede a importação.
      });
  }

  const partes: string[] = [];
  // As posições não têm bloco: cada uma procura-se pelo nome e atualiza-se, e
  // repetir dá o mesmo resultado. Conta-se só para poder dizer onde parou.
  let posicoesTratadas = 0;
  const totalPosicoes = payload.holdings.filter((h) => h.name && h.quantity).length;

  try {
    if (groups.length > 0) {
      const r = await commitTradesImport({
        spaceId: ctx.space.id,
        userId: ctx.user.id,
        groups,
      });
      partes.push(quantos(r.tradesImported, "movimento"));
      if (r.assetsCreated > 0) partes.push(quantos(r.assetsCreated, "investimento criado", "investimentos criados"));
      /**
       * O que já lá estava, dito por palavras.
       *
       * Sem esta frase, reimportar o ficheiro da corretora respondia "0
       * movimentos" e lia-se como avaria — quando é exactamente o que devia
       * acontecer. É a mesma razão por que a importação de despesas conta os
       * duplicados em vez de os engolir.
       */
      if (r.jaRegistados > 0) {
        partes.push(
          r.jaRegistados === 1
            ? "1 já estava registado"
            : `${r.jaRegistados} já estavam registados`,
        );
      }
      if (r.skippedNoFx > 0) {
        partes.push(`${quantos(r.skippedNoFx, "deixado", "deixados")} de fora por falta de câmbio`);
      }
      if (r.falhou) {
        if (r.porConfirmar > 0) {
          partes.push(`${r.porConfirmar} que não consegui confirmar se entraram`);
        }
        // O que entrou tem de aparecer, mesmo que o resto tenha ficado de fora.
        revalidatePath("/patrimonio");
        revalidatePath("/patrimonio/ativos");
        const porEntrar = [quantos(r.faltam, "movimento")];
        if (totalPosicoes > 0) porEntrar.push(quantos(totalPosicoes, "posição", "posições"));
        return {
          error: `A importação não chegou ao fim. Até aqui: ${partes.join(", ")}. Por entrar: ${porEntrar.join(" e ")}. ${REPETIR}`,
        };
      }
    }

    // Uma posição com o mesmo nome atualiza o que já lá está, em vez de criar um
    // segundo ativo igual. Importar duas vezes não duplica a carteira.
    if (payload.holdings.length > 0) {
      // Sem saber o que lá está não se grava: uma leitura falhada fazia nascer a
      // carteira toda outra vez.
      const assets = await repo.listAssets(ctx.space.id);
      const porNome = new Map(assets.map((a) => [a.name.trim().toLowerCase(), a]));
      let criados = 0;
      let atualizados = 0;
      for (const h of payload.holdings) {
        if (!h.name || !h.quantity) continue;
        const existente = porNome.get(h.name.trim().toLowerCase());
        if (existente) {
          await repo.updateAsset(existente.id, ctx.space.id, {
            quantity: h.quantity,
            unitCostCents: h.unitCostCents,
            unitPriceCents: h.unitPriceCents,
          });
          atualizados += 1;
        } else {
          await repo.createAsset({
            spaceId: ctx.space.id,
            name: h.name.slice(0, 120),
            kind: "investimento",
            quantity: h.quantity,
            unitCostCents: h.unitCostCents,
            unitPriceCents: h.unitPriceCents,
            valueCents: null,
            purchasedAt: null,
            notes: null,
            createdBy: ctx.user.id,
          });
          criados += 1;
        }
        posicoesTratadas += 1;
      }
      if (criados > 0) partes.push(quantos(criados, "posição nova", "posições novas"));
      if (atualizados > 0) partes.push(quantos(atualizados, "posição atualizada", "posições atualizadas"));
    }
  } catch {
    revalidatePath("/patrimonio");
    revalidatePath("/patrimonio/ativos");
    if (totalPosicoes > 0) partes.push(`${posicoesTratadas} de ${quantos(totalPosicoes, "posição", "posições")}`);
    return {
      error: `A importação não chegou ao fim.${partes.length > 0 ? ` Até aqui: ${partes.join(", ")}.` : ""} ${REPETIR}`,
    };
  }

  revalidatePath("/patrimonio");
  revalidatePath("/patrimonio/ativos");
  return { ok: true, message: `Importado: ${partes.join(", ")}.` };
}
