"use server";

import { getSpaceContext } from "@/lib/space";
import { ESCRITA_CONGELADA } from "@/lib/congelamento";
import { buscarEuribor } from "@/lib/services/euribor-service";
import {
  creditContractExtractAvailable,
  extractCreditContract,
} from "@/lib/services/credit-contract-service";
import { readPdfText } from "@/lib/import/read-file";
import { getInePriceTable } from "@/lib/services/ine-service";
import {
  INDEXANTES,
  type Indexante,
  type ContratoRevisto,
  procurarLocal,
  precoNaData,
} from "@/lib/domain";
import type { ActionState } from "./_tipos";

export interface ContractExtractState extends ActionState {
  /** A proposta já verificada. Nunca gravada: vai preencher o formulário. */
  revisto?: ContratoRevisto | null;
  /** O que o modelo percebeu do documento, para se ver que leu o ficheiro certo. */
  notas?: string;
}

/** Uma escritura em PDF anda pelos 2 MB. Acima disto é outra coisa qualquer. */
const MAX_CONTRATO_BYTES = 15 * 1024 * 1024;

/**
 * Lê o contrato do crédito e devolve os campos propostos.
 *
 * **O ficheiro não é guardado em lado nenhum.** Entra, dá o texto, é lido e
 * desaparece com o pedido. Um contrato de crédito tem morada, número fiscal e
 * a assinatura de quem o assinou; guardá-lo para nada seria uma responsabilidade
 * que esta app não precisa de ter.
 *
 * O que sai daqui **não é gravado**: preenche o formulário do crédito, que ainda
 * tem de ser conferido e submetido por quem o carregou.
 */
export async function extractCreditContractAction(
  _prev: ContractExtractState,
  formData: FormData,
): Promise<ContractExtractState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Não tens permissão para isto." };
  if (!creditContractExtractAvailable()) {
    return { error: "A leitura assistida não está configurada." };
  }

  const file = formData.get("contract");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Escolhe o ficheiro do contrato." };
  }
  if (file.size > MAX_CONTRATO_BYTES) {
    return { error: "O ficheiro é demasiado grande: o máximo são 15 MB." };
  }

  const nome = (file.name ?? "").toLowerCase();
  let texto = "";
  if (nome.endsWith(".pdf")) {
    const buf = Buffer.from(await file.arrayBuffer());
    texto = await readPdfText(buf).catch(() => "");
  } else if (nome.endsWith(".txt")) {
    texto = await file.text().catch(() => "");
  } else {
    return { error: "Só consigo ler o contrato em PDF ou em texto." };
  }

  const r = await extractCreditContract(texto);
  if (r.problem) return { error: r.problem };
  return { ok: true, revisto: r.revisto ?? null, notas: r.notas };
}

/** Os dois índices que dão a valorização da zona desde a compra. */
export interface InePriceIndice {
  naCompra: { cents: number; period: string } | null;
  hoje: { cents: number; period: string } | null;
}

export interface InePriceOption {
  geodsg: string;
  pricePerM2Cents: number;
  /**
   * O código do sítio no INE. Guarda-se no bem: é o que permite voltar a
   * buscar o índice de uma data passada. O nome não chega — há nomes repetidos
   * entre níveis.
   */
  geocod: string;
  /** O índice na data da compra e o de agora, quando se sabe a data. */
  indice?: InePriceIndice;
  /**
   * Onde é que este sítio está, na hierarquia do INE.
   *
   * Sem isto, "Odivelas" — que é concelho E freguesia dentro dele — dava dois
   * botões com a mesma etiqueta e preços diferentes, e não havia forma de
   * escolher. O nome sozinho não chega.
   */
  dentroDe: string | null;
  /** A categoria de alojamento, quando o indicador a separa. */
  categoria: string | null;
}

export interface InePriceLookup {
  error?: string;
  /** O que se escolheu sozinho, quando o nome bateu certo. */
  escolhido?: InePriceOption | null;
  /** O nome batia certo por inteiro, ou foi uma aproximação? */
  exato?: boolean;
  /** Nomes parecidos, para se escolher à mão. */
  candidatos?: InePriceOption[];
  /** O período do INE, para a proveniência. */
  period?: string;
}

/**
 * O preço mediano por m² que o INE publica para um concelho.
 *
 * Chamada direta em vez de `useFormState`: isto vive **dentro** do formulário do
 * bem, e um `<form>` dentro de outro `<form>` não é HTML válido.
 *
 * Não grava nada. Devolve o preço para se pôr no campo, e quando o nome não é
 * inequívoco devolve os candidatos em vez de escolher — há duas Lagoas em
 * Portugal, uma nos Açores e outra no Algarve, com o dobro do preço uma da
 * outra.
 */
export async function lookupPropertyPriceAction(
  local: string,
  /** A data da escritura, para se ir buscar o índice da altura. */
  purchasedAt?: string | null,
): Promise<InePriceLookup> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Não tens permissão para isto." };

  const query = String(local ?? "").trim();
  if (!query) return { error: "Escreve o concelho." };

  const { table, problem } = await getInePriceTable();
  if (!table) return { error: problem ?? "Não consegui obter os preços do INE." };

  const compra = /^\d{4}-\d{2}-\d{2}$/.test(String(purchasedAt ?? "")) ? String(purchasedAt) : null;

  const r = procurarLocal(table.rows, query);
  const opcao = (c: {
    row: { geocod: string; geodsg: string; pricePerM2Cents: number; categoria?: string | null };
    dentroDe: string | null;
  }): InePriceOption => ({
    geodsg: c.row.geodsg,
    pricePerM2Cents: c.row.pricePerM2Cents,
    geocod: c.row.geocod,
    dentroDe: c.dentroDe,
    categoria: c.row.categoria ?? null,
    // Os dois índices do MESMO sítio: o da data da compra e o de agora. É a
    // razão entre eles que faz o valor do imóvel acompanhar a zona.
    indice: compra
      ? {
          naCompra: precoNaData(table.periodos, c.row.geocod, compra),
          hoje: precoNaData(table.periodos, c.row.geocod, new Date().toISOString().slice(0, 10)),
        }
      : undefined,
  });

  if (r.escolhido) {
    return {
      escolhido: opcao(r.escolhido),
      exato: r.exato,
      candidatos: [],
      period: table.period,
    };
  }
  if (r.candidatos.length > 0) {
    return { escolhido: null, candidatos: r.candidatos.map(opcao), period: table.period };
  }
  return { error: `O INE não tem "${query}" na lista de ${table.rows.length} sítios.` };
}

/**
 * Ir buscar a Euribor do prazo pedido.
 *
 * Devolve o valor e de quando ele é; não grava nada. Quem decide se o escreve
 * no campo é a pessoa — o valor do indexante entra num plano que projeta
 * prestações até 2055, e não é coisa para se preencher sozinha nas costas de
 * ninguém.
 */
export interface EuriborState extends ActionState {
  pct?: number | null;
  nota?: string | null;
}

export async function buscarEuriborAction(
  _prev: EuriborState,
  formData: FormData,
): Promise<EuriborState> {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") return { error: "Não tens permissão para isto." };
  if (ctx.congelado) return { error: ESCRITA_CONGELADA };

  const bruto = String(formData.get("indexante") ?? "");
  if (!(bruto in INDEXANTES)) return { error: "Indexante desconhecido." };

  const r = await buscarEuribor(bruto as Indexante);
  if (r.problem || r.pct === null) {
    return { error: r.problem ?? "Não consegui obter a Euribor." };
  }
  return { ok: true, pct: r.pct, nota: r.nota, message: r.nota ?? undefined };
}
