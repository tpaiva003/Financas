"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { getSpaceContext, type SpaceContext } from "@/lib/space";
import { porqueNaoGravou } from "@/lib/form-helpers";
import { ESCRITA_CONGELADA } from "@/lib/congelamento";
import { getRepository } from "@/lib/data";
import { tabelaInexistente } from "@/lib/data/tabela-inexistente";
import { lerComerciantes } from "@/lib/services/comerciantes-service";
import {
  escolherDestino,
  nomeProposto,
  planoDarNome,
  planoJuntar,
  planoSeparar,
  planoTirarNome,
  type PlanoDeAlcunhas,
  type ResultadoJuncao,
} from "@/lib/domain";

const SEM_PERMISSAO = "Só os participantes plenos podem juntar comerciantes.";
const DESAPARECEU = "Esse comerciante já não está na lista. Atualiza a página e tenta outra vez.";

const chave = z.string().trim().min(1).max(200);
const nome = z
  .string()
  .transform((s) => s.replace(/\s+/g, " ").trim())
  .pipe(z.string().max(60, "O nome é grande de mais (máximo 60 letras)."));

const juntarSchema = z.object({
  keys: z.array(chave).max(50),
  destino: chave.optional(),
  nome,
});
const nomeSchema = z.object({ key: chave, nome: nome.pipe(z.string().min(1, "Escreve um nome.")) });

function erroDe(e: z.ZodError): ResultadoJuncao {
  return { error: e.issues[0]?.message ?? "Dados inválidos." };
}

/** Grava o plano, ou diz porque não gravou. `null` quando correu bem. */
async function aplicar(ctx: SpaceContext, plano: PlanoDeAlcunhas): Promise<ResultadoJuncao | null> {
  const repo = getRepository();
  try {
    await repo.upsertMerchantAliases(ctx.space.id, plano.gravar, ctx.user.id);
    await repo.deleteMerchantAliases(ctx.space.id, plano.apagar);
  } catch (e) {
    if (tabelaInexistente(e, "merchant_aliases")) {
      return {
        error:
          "Ainda não dá para guardar isto: falta correr a migração 0047 na base de dados. " +
          "Os relatórios continuam como estavam.",
      };
    }
    return { error: porqueNaoGravou(e, "a alteração") };
  }
  revalidatePath("/relatorios");
  revalidatePath("/relatorios/categorias");
  return null;
}

/** Junta dois ou mais comerciantes. Só agrupa: as despesas ficam como estão. */
export async function juntarComerciantesAction(formData: FormData): Promise<ResultadoJuncao> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: SEM_PERMISSAO };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };

  const dados = juntarSchema.safeParse({
    keys: formData.getAll("key"),
    destino: formData.get("destino") || undefined,
    nome: formData.get("nome") ?? "",
  });
  if (!dados.success) return erroDe(dados.error);

  const keys = [...new Set(dados.data.keys)];
  if (keys.length < 2) return { error: "Escolhe dois comerciantes diferentes." };

  const { guardadas, grupos } = await lerComerciantes(ctx.space.id, ctx.viewerMemberId);
  const escolhidos = grupos.filter((g) => keys.includes(g.key));
  if (escolhidos.length !== keys.length) return { error: DESAPARECEU };

  const destino =
    escolhidos.find((g) => g.key === dados.data.destino) ?? escolherDestino(escolhidos);
  const final = dados.data.nome || nomeProposto(destino).slice(0, 60);
  const plano = planoJuntar(guardadas, keys, destino.key, final);
  if (!plano) return { error: "Esses já estão juntos." };

  return (await aplicar(ctx, plano)) ?? { message: `Juntos em «${final}».` };
}

/** Dá nome a um comerciante. */
export async function darNomeComercianteAction(formData: FormData): Promise<ResultadoJuncao> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: SEM_PERMISSAO };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };

  const dados = nomeSchema.safeParse({
    key: formData.get("key") ?? "",
    nome: formData.get("nome") ?? "",
  });
  if (!dados.success) return erroDe(dados.error);

  const { guardadas, grupos } = await lerComerciantes(ctx.space.id, ctx.viewerMemberId);
  if (!grupos.some((g) => g.key === dados.data.key)) return { error: DESAPARECEU };

  const plano = planoDarNome(guardadas, dados.data.key, dados.data.nome);
  return (await aplicar(ctx, plano)) ?? { message: `Passa a chamar-se «${dados.data.nome}».` };
}

/** Tira o nome dado e volta ao original. As junções ficam. */
export async function tirarNomeComercianteAction(formData: FormData): Promise<ResultadoJuncao> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: SEM_PERMISSAO };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };

  const { guardadas, grupos } = await lerComerciantes(ctx.space.id, ctx.viewerMemberId);
  const grupo = grupos.find((g) => g.key === formData.get("key"));
  if (!grupo) return { error: DESAPARECEU };

  const original = (grupo.membros.find((m) => m.key === grupo.key) ?? grupo.membros[0]!).label;
  const plano = planoTirarNome(guardadas, grupo.key, original);
  return (await aplicar(ctx, plano)) ?? { message: `Voltou a chamar-se «${original}».` };
}

/** Desfaz uma junção. */
export async function separarComercianteAction(formData: FormData): Promise<ResultadoJuncao> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: SEM_PERMISSAO };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };

  const { guardadas, grupos } = await lerComerciantes(ctx.space.id, ctx.viewerMemberId);
  const origem = String(formData.get("key") ?? "");
  const grupo = grupos.find((g) => g.key !== origem && g.membros.some((m) => m.key === origem));
  const membro = grupo?.membros.find((m) => m.key === origem);
  if (!membro) return { error: DESAPARECEU };

  const plano = planoSeparar(guardadas, origem);
  return (await aplicar(ctx, plano)) ?? { message: `«${membro.label}» voltou a contar à parte.` };
}
