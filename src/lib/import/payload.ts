/**
 * O que volta do ecrã de revisão, lido sem acreditar nele.
 *
 * A pré-visualização sai do servidor, é editada no browser e volta em JSON.
 * Entre as duas viagens já não é a app que garante a forma: uma data que não
 * existe ou um montante com casas decimais entravam na base de dados, ou
 * faziam-na recusar o bloco inteiro com um erro que ninguém percebia.
 *
 * **As regras são as de quem lê o ficheiro, e não mais apertadas.** O que a
 * leitura aceita hoje tem de passar aqui: um extrato legítimo recusado nesta
 * porta é pior do que o problema que ela resolve. Por isso os textos compridos
 * cortam-se em vez de se recusarem.
 */

import { z } from "zod";
import { parseDate } from "./columns";
import type { ImportCommitPayload } from "./types";

/**
 * Linhas por importação. Uma confirmação cabe em 1 MB, que é o limite do
 * servidor, e isso dá menos de metade disto: nenhum ficheiro que hoje passe
 * fica de fora.
 */
export const MAX_LINHAS = 10_000;
/** Dez mil milhões de euros. Acima disto a coluna lida não era a do valor. */
const MAX_CENTS = 1_000_000_000_000;

const id = z.string().min(1).max(100);
const texto = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .transform((s) => s.slice(0, max));
/** "AAAA-MM-DD" e no calendário: 31 de fevereiro não passa. */
const data = z.string().refine((s) => parseDate(s) === s);
const centimos = z.number().int().min(-MAX_CENTS).max(MAX_CENTS);
const contagem = z.number().int().min(0).max(1_000_000);

/**
 * O formato a guardar. Se vier estragado ignora-se: guardar o formato é um
 * extra e nunca impede a importação.
 */
const formato = z
  .object({
    fingerprint: id,
    label: z.string().max(200),
    header: z.array(z.string().transform((s) => s.slice(0, 200))).max(1000),
    mapping: z.record(z.string().max(40), z.union([z.number().finite(), z.boolean()])),
  })
  .nullish()
  .catch(null);

const extrato = z.object({
  defaultSpaceId: z.string().max(100),
  source: z.string().max(100),
  fileName: z.string().transform((s) => s.slice(0, 500)),
  rowCount: contagem,
  duplicateCount: contagem,
  payerId: id,
  splitType: z.enum(["EQUAL", "PERCENT", "SOLE"]),
  // Os limites da percentagem são de quem a usa: com partes iguais não conta.
  percentA: z
    .number()
    .finite()
    .nullish()
    .transform((n) => n ?? undefined),
  soleMemberId: z
    .string()
    .max(100)
    .nullish()
    .transform((s) => s ?? undefined),
  rows: z
    .array(
      z.object({
        uid: z.string().regex(/^[\w-]{1,64}$/),
        description: texto(500),
        transactionDate: data,
        amountCents: centimos,
        categoryId: z
          .string()
          .max(100)
          .nullish()
          .transform((s) => s || null),
        kind: z.enum(["shared", "personal"]),
        spaceId: z.string().max(100),
      }),
    )
    .max(MAX_LINHAS),
  saveTemplate: formato,
}) satisfies z.ZodType<ImportCommitPayload, z.ZodTypeDef, unknown>;

/** Um preço que o ficheiro pode não trazer. */
const preco = centimos.nullish().transform((n) => n ?? null);
const quantidade = z.number().finite().min(-1e12).max(1e12);

const corretora = z
  .object({
    groups: z
      .array(
        z.object({
          name: texto(120),
          existingAssetId: z
            .string()
            .max(100)
            .nullish()
            .transform((s) => s || null),
          jaDescontados: z.array(z.string().max(100)).max(MAX_LINHAS).optional(),
          trades: z.array(
            z.object({
              date: data,
              name: texto(120),
              kind: z.enum(["compra", "venda", "dividendo", "custo"]),
              // Sempre positivos: o sentido está no tipo.
              quantity: quantidade.min(0),
              unitPriceCents: centimos.min(0).nullable(),
              amountCents: centimos.min(0).nullable(),
              currency: z
                .string()
                .regex(/^[A-Z]{3}$/)
                .nullable(),
              fxRate: z.number().finite().positive().nullable(),
              exchange: z.string().max(24).nullable(),
            }),
          ),
        }),
      )
      .max(MAX_LINHAS)
      .default([]),
    holdings: z
      .array(
        z.object({
          name: texto(120),
          quantity: quantidade,
          unitCostCents: preco,
          unitPriceCents: preco,
        }),
      )
      .max(MAX_LINHAS)
      .default([]),
    saveTemplate: formato,
  })
  .refine((p) => p.groups.reduce((n, g) => n + g.trades.length, 0) <= MAX_LINHAS, {
    path: ["groups"],
    params: { demasiadas: true },
  });

export type BrokerCommitPayload = z.infer<typeof corretora>;

type Lido<T> = { dados: T } | { error: string };

export const lerPayloadDoExtrato = (raw: unknown): Lido<ImportCommitPayload> => ler(extrato, raw);
export const lerPayloadDaCorretora = (raw: unknown): Lido<BrokerCommitPayload> =>
  ler(corretora, raw);

const CAMPOS: Record<string, string> = {
  transactionDate: "tem uma data que não existe",
  date: "tem uma data que não existe",
  amountCents: "tem um valor que não consigo usar",
  unitPriceCents: "tem um preço que não consigo usar",
  unitCostCents: "tem um preço que não consigo usar",
  quantity: "tem uma quantidade que não consigo usar",
  fxRate: "tem uma taxa de câmbio que não consigo usar",
};

function ler<T>(esquema: z.ZodType<T, z.ZodTypeDef, unknown>, raw: unknown): Lido<T> {
  let json: unknown;
  try {
    json = JSON.parse(String(raw ?? ""));
  } catch {
    return { error: "Dados de importação inválidos." };
  }
  const r = esquema.safeParse(json);
  if (r.success) return { dados: r.data };

  const problema = r.error.issues[0]!;
  if (
    (problema.code === "too_big" && problema.type === "array") ||
    (problema.code === "custom" && problema.params?.demasiadas)
  ) {
    return {
      error: `São linhas a mais para uma importação só (máximo ${MAX_LINHAS}). Não foi importado nada: divide o ficheiro.`,
    };
  }

  // Diz-se qual é a linha, para se poder desligar essa e importar as outras.
  const campo = CAMPOS[String(problema.path.at(-1))];
  const linha = problema.path
    .slice(0, -1)
    .reduce<unknown>((o, k) => (o as Record<string | number, unknown>)?.[k], json) as
    | { description?: unknown; name?: unknown }
    | undefined;
  const nome = linha?.description ?? linha?.name;
  if (campo && typeof nome === "string" && nome.trim()) {
    return { error: `A linha "${nome.trim().slice(0, 60)}" ${campo}. Não foi importado nada.` };
  }
  return { error: "Dados de importação inválidos. Não foi importado nada." };
}
