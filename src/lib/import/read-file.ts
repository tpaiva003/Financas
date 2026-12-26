/**
 * Leitura de ficheiros de extrato para uma grelha de células (server-side).
 *
 * Suporta Excel (.xlsx/.xls) e texto (.csv/.txt) com deteção do separador.
 * Devolve sempre `string[][]` cru: a interpretação (que coluna é o quê) fica
 * em `columns.ts`, que é puro e testado.
 *
 * NOTA DE SEGURANÇA: o `xlsx` do npm não tem correção para as falhas conhecidas,
 * e ler a folha em arrays (`header: 1`) **não** chega: protege o que nós fazemos
 * com as células, não o que a biblioteca faz a abrir o ficheiro. Por isso cada
 * leitura corre dentro de `comPrototiposGuardados`, que repõe os objetos de base
 * do JavaScript e recusa o ficheiro que lhes tenha mexido.
 */

import type { Range, WorkSheet } from "xlsx";
import type { Grid } from "./columns";
import { universoLinesToGrid } from "./pdf-universo";

export const MAX_IMPORT_BYTES = 8 * 1024 * 1024; // 8 MB

/** Linhas por folha de cálculo. Décadas de extratos cabem aqui. */
export const MAX_IMPORT_ROWS = 50_000;

/**
 * Quantas linhas se lêem para lá do limite, só para saber que existem.
 *
 * Uma folha com linhas em branco logo a seguir ao limite parecia acabar ali; a
 * folga é o que deixa ver que continua.
 */
const FOLGA_DE_LINHAS = 1_000;

/**
 * O ficheiro foi lido e recusado, com um motivo que se pode mostrar a quem o
 * carregou. Os outros erros são da biblioteca e não dizem nada a ninguém.
 */
export class FicheiroRecusado extends Error {
  override name = "FicheiroRecusado";
}

/** Os objetos de que tudo o resto herda, e que nenhum ficheiro pode mudar. */
const OBJETOS_DE_BASE: object[] = [
  ...[
    Object, Array, Function, String, Number, Boolean, Date, RegExp, Map, Set, Promise, Error,
  ].flatMap((c) => [c, c.prototype as object]),
  // Os métodos que qualquer objeto herda (`toString` e companhia) também são
  // objetos, e alcançam-se a partir de um objeto qualquer.
  ...Object.values(Object.getOwnPropertyDescriptors(Object.prototype))
    .map((d) => d.value as unknown)
    .filter((v): v is object => typeof v === "function" && v !== Object),
];

/**
 * Corre uma leitura e garante que os objetos de base saem dela como entraram.
 *
 * Repõe o que mudou mesmo que a leitura rebente, e nesse caso o motivo que se dá
 * é este e não o do erro. Só serve para trabalho **síncrono**: com um `await` lá
 * dentro, outro pedido corria a meio e via os objetos já mexidos.
 */
export function comPrototiposGuardados<T>(ler: () => T): T {
  const antes = OBJETOS_DE_BASE.map(
    (o) => new Map(Reflect.ownKeys(o).map((k) => [k, Reflect.getOwnPropertyDescriptor(o, k)!])),
  );
  let mexido = false;
  try {
    return ler();
  } finally {
    // Primeiro sai o que é novo: enquanto lá estiver, até os descritores que se
    // usam a seguir para repor o resto o herdavam.
    OBJETOS_DE_BASE.forEach((o, i) => {
      for (const k of Reflect.ownKeys(o)) {
        if (antes[i]!.has(k)) continue;
        mexido = true;
        Reflect.deleteProperty(o, k);
      }
    });
    OBJETOS_DE_BASE.forEach((o, i) => {
      for (const [k, era] of antes[i]!) {
        const e = Reflect.getOwnPropertyDescriptor(o, k);
        if (e && Object.is(e.value, era.value) && e.get === era.get && e.set === era.set) continue;
        mexido = true;
        Reflect.defineProperty(o, k, era);
      }
    });
    if (mexido) {
      // Num `finally`, este erro toma o lugar do resultado e do erro da leitura.
      throw new FicheiroRecusado(
        "Este ficheiro tem conteúdo que não é de um extrato e foi recusado. Exporta-o outra vez do banco, ou guarda-o como CSV.",
      );
    }
  }
}

/** Divide uma linha de CSV respeitando aspas ("a,b" fica numa só célula). */
function splitCsvLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else inQuotes = false;
      } else cur += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === sep) {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out.map((c) => c.trim());
}

/** O separador mais frequente nas primeiras linhas (fora de aspas). */
function detectSeparator(text: string): string {
  const sample = text.split(/\r?\n/).slice(0, 20).join("\n");
  const counts: Record<string, number> = { ";": 0, ",": 0, "\t": 0 };
  let inQuotes = false;
  for (const ch of sample) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes && ch in counts) counts[ch]! += 1;
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0]![0];
}

function readCsv(buf: Buffer): Grid {
  // Remove BOM, que faria o primeiro cabeçalho não casar.
  const text = buf.toString("utf8").replace(/^﻿/, "");
  const sep = detectSeparator(text);
  return text
    .split(/\r?\n/)
    .filter((l) => l.trim() !== "")
    .map((l) => splitCsvLine(l, sep));
}

/**
 * Recusa a folha que passa do limite de linhas.
 *
 * Ler só as primeiras e seguir era pior do que não ler: o extrato parecia
 * inteiro e faltavam-lhe despesas sem nada o dizer. Olha-se para o tamanho que a
 * folha declara (`!fullref`, que só existe quando se parou antes do fim) e para
 * as células que chegaram mesmo, porque nem todos os formatos o declaram.
 */
function recusarSeNaoCabe(sheet: WorkSheet, decodeRange: (ref: string) => Range): void {
  const declarado = sheet["!fullref"] as string | undefined;
  let linhas = declarado ? decodeRange(declarado).e.r + 1 : 0;
  for (const ref of Object.keys(sheet)) {
    const m = /^[A-Z]+(\d+)$/.exec(ref);
    if (m) linhas = Math.max(linhas, Number(m[1]));
  }
  if (linhas > MAX_IMPORT_ROWS) {
    const n = (x: number) => String(x).replace(/\B(?=(\d{3})+$)/g, " ");
    throw new FicheiroRecusado(
      `A folha vai até à linha ${n(linhas)} e o máximo são ${n(MAX_IMPORT_ROWS)}. Não importei nada, para não ficar a meio. Divide-a por períodos, ou copia só as linhas preenchidas para uma folha nova.`,
    );
  }
}

/**
 * Lê o VALOR da célula, não o texto que o Excel desenha.
 *
 * Isto era `raw: false`, que devolve a célula já formatada — ou seja, o que se
 * vê no ecrã. Parece inofensivo e não é: o formato de número do Excel decide se
 * o sinal negativo aparece. Com `#,##0;[Red]#,##0` — negativo a vermelho, que é
 * o que várias localizações oferecem por omissão — o `-23` chega aqui como
 * `"23"`. Numa coluna de quantidades de corretora, isso transforma **todas as
 * vendas em compras**, em silêncio, e a posição e a rentabilidade ficam
 * corrompidas sem nada avisar.
 *
 * Com `raw: true` recebemos o número, e o sinal vem com ele. As datas continuam
 * a chegar como `Date` por causa do `cellDates`, e o texto continua texto. O
 * `parseAmountCents` já lida com o que sai daqui: "1234.56" é lido igual a
 * "1 234,56 €".
 */
async function readXlsx(buf: Buffer): Promise<Grid> {
  // Import dinâmico, como o pdf-parse logo abaixo e pela mesma razão: são
  // 7,3 MB que só interessam a quem carregou mesmo uma folha de cálculo. Com
  // o import estático, todas as rotas que alcançavam este módulo (via
  // actions/importacao.ts) pagavam-no no arranque a frio.
  const XLSX = await import("xlsx");
  const rows = comPrototiposGuardados(() => {
    const wb = XLSX.read(buf, {
      type: "buffer",
      cellDates: true,
      raw: true,
      sheetRows: MAX_IMPORT_ROWS + FOLGA_DE_LINHAS,
    });
    const sheetName = wb.SheetNames[0];
    const sheet = sheetName ? wb.Sheets[sheetName] : undefined;
    if (!sheet) return [];
    recusarSeNaoCabe(sheet, XLSX.utils.decode_range);

    // header: 1 => matriz de arrays (nunca objetos com chaves do ficheiro).
    return XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      raw: true,
      defval: "",
      blankrows: false,
    });
  });

  return rows.map((row) =>
    (Array.isArray(row) ? row : []).map((cell) => {
      if (cell instanceof Date) return cell.toISOString().slice(0, 10);
      return cell == null ? "" : String(cell).trim();
    }),
  );
}

/**
 * O texto cru de um PDF.
 *
 * Serve os dois usos que a app tem para PDF: a grelha dos extratos e a leitura
 * de um contrato. Devolve vazio num PDF digitalizado — que é uma imagem e não
 * tem texto nenhum lá dentro — e quem chama diz isso a quem carregou, em vez de
 * seguir com zero linhas e dar a entender que o ficheiro não tinha nada.
 */
export async function readPdfText(buf: Buffer): Promise<string> {
  // Import dinâmico: a biblioteca só é carregada quando há mesmo um PDF.
  // Usamos o módulo interno porque o index de `pdf-parse` tem um bloco de debug
  // que tenta ler um ficheiro de teste do próprio pacote quando empacotado.
  const mod = await import("pdf-parse/lib/pdf-parse.js");
  const pdfParse = (mod.default ?? mod) as (b: Buffer) => Promise<{ text: string }>;
  const data = await pdfParse(buf);
  return data.text ?? "";
}

/**
 * Extrai o texto de um PDF e converte-o em grelha. Para já só o extrato do
 * cartão Universo; outros PDFs devolvem vazio (a UI explica que não reconheceu).
 */
async function readPdf(buf: Buffer): Promise<Grid> {
  const text = await readPdfText(buf);
  const lines = text.split("\n").map((l) => l.trim());
  return universoLinesToGrid(lines);
}

/** Lê o ficheiro carregado para uma grelha de células. */
export async function readUploadToGrid(file: File): Promise<Grid> {
  const buf = Buffer.from(await file.arrayBuffer());
  const name = (file.name ?? "").toLowerCase();
  const isText = name.endsWith(".csv") || name.endsWith(".txt") || name.endsWith(".tsv");
  const isPdf = name.endsWith(".pdf");
  const grid = isPdf ? await readPdf(buf) : isText ? readCsv(buf) : await readXlsx(buf);
  // Remove linhas totalmente vazias, que baralham a deteção do cabeçalho.
  return grid.filter((r) => r.some((c) => (c ?? "").trim() !== ""));
}
