"use server";

import { revalidatePath } from "next/cache";
import { getSpaceContext } from "@/lib/space";
import { porqueNaoGravou } from "@/lib/form-helpers";
import { ESCRITA_CONGELADA } from "@/lib/congelamento";
import { getRepository } from "@/lib/data";
import { atualizarDatasDeMercado } from "@/lib/services/datas-service";
import { atualizarSetores } from "@/lib/services/setores-service";
import { descobrirMarcas } from "@/lib/services/marca-service";
import { SETORES_PT, TIPOS_PT } from "@/lib/domain";
import type { ActionState } from "./_tipos";

/**
 * Descobrir e gravar a marca dos investimentos que ainda não a têm.
 *
 * **Aplica sem perguntar, ao contrário do símbolo — e a diferença é o que está
 * em jogo.** Um símbolo errado devolve um preço plausível todos os dias, para
 * sempre, e ninguém desconfia; um logo errado é um logo errado, vê-se, e
 * arranja-se apagando o domínio. Pedir confirmação uma a uma para uma coisa
 * decorativa era fazer trabalho por nada.
 */
export async function descobrirMarcasAction(
  _prev: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };

  const repo = getRepository();
  const bens = await repo.listAssets(ctx.space.id).catch(() => []);
  const semMarca = bens.filter((a) => a.kind === "investimento" && !a.logoDomain);
  if (semMarca.length === 0) return { ok: true, message: "Todos já têm marca." };

  const encontradas = await descobrirMarcas(semMarca.map((a) => a.name)).catch(() => []);
  const porNome = new Map(encontradas.map((m) => [m.nome, m.dominio]));

  let gravadas = 0;
  for (const bem of semMarca) {
    const dominio = porNome.get(bem.name);
    if (!dominio) continue;
    try {
      await repo.updateAsset(bem.id, ctx.space.id, { logoDomain: dominio });
      gravadas += 1;
    } catch (e) {
      return { error: porqueNaoGravou(e, "a marca") };
    }
  }

  revalidatePath("/patrimonio");
  // Diz sempre o que ficou de fora: um resultado que só conta os acertos
  // lê-se como "está tudo tratado", e não está.
  const faltam = semMarca.length - gravadas;
  return {
    ok: true,
    message:
      faltam > 0
        ? `${gravadas} de ${semMarca.length} com logo. ${faltam} sem marca reconhecível: esses ficam com as iniciais.`
        : `${gravadas} com logo.`,
  };
}

/**
 * Ir buscar o setor dos investimentos que ainda não o têm.
 *
 * Um lote de cada vez, e diz sempre quantos ficaram para trás: um resultado que
 * só conta os acertos lê-se como "está tudo tratado", e não está.
 */
export async function descobrirSetoresAction(
  _prev: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };

  const r = await atualizarSetores(ctx.space.id).catch(() => null);
  if (!r) return { error: "Não consegui falar com a fonte dos dados. Tenta daqui a pouco." };
  if (r.consultados === 0) {
    return { ok: true, message: "Já perguntei por todos os que têm símbolo." };
  }

  revalidatePath("/patrimonio");
  revalidatePath("/relatorios/patrimonio");

  const partes: string[] = [`${r.gravados} com setor`];
  // Um fundo sem setor na fonte não é uma falha, e dizer-lhe "falhou" mandava
  // alguém procurar um problema que não existe.
  if (r.semSetorNaFonte > 0) {
    partes.push(
      `${r.semSetorNaFonte} sem classificação na fonte (é o normal nos fundos e ETF)`,
    );
  }
  if (r.falhados > 0) partes.push(`${r.falhados} sem resposta, que se repetem à próxima`);
  /**
   * O que ficou por fazer, sempre à vista.
   *
   * Um lote que trata oito de quarenta e diz só "8 com setor" lê-se como "está
   * tratado" — e a pessoa fica a olhar para uma tabela meia por classificar sem
   * perceber que só tem de carregar outra vez.
   */
  if (r.porFazer > 0) {
    partes.push(
      r.faltouTempo
        ? `faltam ${r.porFazer}, que não coube no tempo desta passagem: carrega outra vez`
        : `faltam ${r.porFazer} para a próxima passagem: carrega outra vez`,
    );
  }

  return { ok: true, message: `${partes.join("; ")}.` };
}

/**
 * Classificar à mão o que a fonte não classificou.
 *
 * **Porque é que isto tem de existir.** A consulta automática resolve a maioria
 * e deixa sempre um resto: investimentos sem símbolo (a quem não há a quem
 * perguntar), fundos que a fonte não classifica por setor, e nomes que ela não
 * conhece. Enquanto esse resto ficar por classificar, as percentagens da
 * exposição estão incompletas — e o ecrã diz que estão, o que torna a lacuna
 * visível e sem forma de a fechar. Isto é a forma de a fechar.
 *
 * **Grava tudo de uma vez.** Um botão por linha eram doze idas ao servidor e
 * doze recargas da página para arrumar uma carteira.
 *
 * **Só valores conhecidos entram.** O que vem de um formulário é texto que
 * alguém pôs lá, e um setor escrito à mão fora da lista abria um grupo novo
 * numa análise que se lê por percentagens. Um valor que não seja das listas é
 * ignorado, não é gravado a torto e a direito.
 */
export async function classificarInvestimentosAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };

  const repo = getRepository();
  const bens = await repo.listAssets(ctx.space.id);
  const investimentos = new Map(
    bens.filter((a) => a.kind === "investimento").map((a) => [a.id, a]),
  );

  let mexidos = 0;
  for (const [id, bem] of investimentos) {
    const setor = String(formData.get(`setor-${id}`) ?? "").trim();
    const tipo = String(formData.get(`tipo-${id}`) ?? "").trim();

    const patch: { sector?: string | null; instrumento?: string | null } = {};
    // `SETORES_PT` tem as chaves como a fonte as escreve; é isso que se grava,
    // para a tradução continuar a viver num sítio só.
    if (setor && setor in SETORES_PT && setor !== bem.sector) patch.sector = setor;
    if (tipo && tipo in TIPOS_PT && tipo !== bem.instrumento) patch.instrumento = tipo;
    if (Object.keys(patch).length === 0) continue;

    // O `space_id` filtra a escrita: um id vindo de um formulário não é prova
    // de nada, e o bem já foi procurado dentro deste ambiente.
    await repo.updateAsset(id, ctx.space.id, patch);
    mexidos += 1;
  }

  if (mexidos === 0) return { ok: true, message: "Não havia nada por mudar." };

  revalidatePath("/patrimonio");
  revalidatePath("/relatorios/patrimonio");
  return {
    ok: true,
    message: mexidos === 1 ? "Um investimento classificado." : `${mexidos} investimentos classificados.`,
  };
}

// ---- Datas de mercado -------------------------------------------------------

/**
 * Ir buscar as datas de resultados e dividendos dos investimentos em carteira.
 *
 * **A pedido e não a cada visita.** São uma chamada por símbolo a uma fonte
 * externa; correr isto sozinho ao abrir a carteira punha dezenas de pedidos numa
 * função com tempo limitado. O serviço salta os que já foram consultados esta
 * semana, por isso carregar duas vezes seguidas não faz nada da segunda.
 */
export async function atualizarDatasAction(
  _prev: ActionState,
  _formData: FormData,
): Promise<ActionState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Sem permissão." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };

  const r = await atualizarDatasDeMercado(ctx.space.id, { force: true });
  revalidatePath("/patrimonio");

  if (r.consultados === 0) {
    return { ok: true, message: "Não há investimentos com símbolo em carteira." };
  }
  if (r.gravados === 0) {
    return {
      error: `Não consegui obter datas para nenhum dos ${r.consultados}. A fonte pode estar a recusar: as cotações não são afetadas.`,
    };
  }
  // Diz sempre o que ficou de fora: um resultado que só conta os acertos lê-se
  // como "está tudo tratado", e não está.
  return {
    ok: true,
    message:
      r.falhados > 0
        ? `${r.gravados} de ${r.consultados} com datas novas. ${r.falhados} não deram: a fonte não os conhece ou recusou.`
        : `${r.gravados} ${r.gravados === 1 ? "investimento" : "investimentos"} com datas em dia.`,
  };
}
