/**
 * As conclusões dos relatórios, escritas em frase.
 *
 * Quem abre "Em que gasto" quer uma resposta, e a página dava-lhe oito números
 * para a encontrar. A frase sai dos mesmos números que estão por baixo dela:
 * nada aqui refaz contas, só escolhe o que dizer.
 *
 * **Vem em pedaços e não num texto.** Os montantes têm de poder ser tapados no
 * modo privacidade, e dentro de uma cadeia já ninguém os encontra.
 */

import type { AverageRow, AveragesResult } from "./averages";
import { formatCents } from "./money";
import type { CarteiraPorSetor } from "./setores";
import type { AnalisePatrimonio } from "./analise-patrimonio";
import { monthLabel, type BaselineMode, type MonthComparison, type MonthPoint } from "./reports";

export type Pedaco = string | { cents: number };

/** A frase corrida, com os montantes à vista. Para testes e leitores de ecrã. */
export function emTexto(frase: readonly Pedaco[]): string {
  return frase.map((p) => (typeof p === "string" ? p : formatCents(p.cents))).join("");
}

const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

/** "agosto", ou "agosto de 2025" quando o ano não é o de `perto`. */
export function mesPorExtenso(ym: string, perto = ""): string {
  const nome = MESES[Number(ym.slice(5, 7)) - 1] ?? ym;
  return ym.slice(0, 4) === perto.slice(0, 4) ? nome : `${nome} de ${ym.slice(0, 4)}`;
}

/** Acima disto a percentagem deixa de dizer alguma coisa ("mais 1 900%"). */
const PCT_QUE_AINDA_SE_LE = 200;

interface DadosDaFrase {
  hoje: string;
  ym: string;
  /** Há mais alguém no ambiente? Muda "gastaste" para "gastaram". */
  varios: boolean;
  totalCents: number;
  ateAoDia: number | null;
  referencia: {
    /** Como se diz a seguir a "do que": "em julho", "a média dos 3 meses anteriores". */
    nome: string;
    cents: number;
    /** `false` quando desse período não há registo nenhum. */
    existe: boolean;
    /** O que dizer nesse caso. */
    falta: string;
  };
  linhas: { label: string; currentCents: number; deltaCents: number }[];
}

function fraseDoMes(d: DadosDaFrase): Pedaco[] {
  const quando = `em ${mesPorExtenso(d.ym, d.hoje)}${d.ateAoDia ? ` até dia ${d.ateAoDia}` : ""}`;
  if (d.totalCents < 0) {
    return [
      `As devoluções passaram as despesas ${quando}, em `,
      { cents: -d.totalCents },
      ".",
    ];
  }

  const frase: Pedaco[] = [d.varios ? "Gastaram " : "Gastaste ", { cents: d.totalCents }, ` ${quando}`];
  const { referencia: ref } = d;
  if (!ref.existe) return [...frase, `. ${ref.falta}`];

  const corte = d.ateAoDia ? " até ao mesmo dia" : "";
  const delta = d.totalCents - ref.cents;
  const pct = ref.cents > 0 ? Math.round((Math.abs(delta) / ref.cents) * 100) : null;
  if (delta === 0) {
    frase.push(`, o mesmo que ${ref.nome}${corte}.`);
  } else if (pct === 0) {
    frase.push(`, quase o mesmo que ${ref.nome}${corte}.`);
  } else {
    const sentido = delta > 0 ? "mais" : "menos";
    if (pct === null || pct > PCT_QUE_AINDA_SE_LE) {
      frase.push(`, ${sentido} `, { cents: Math.abs(delta) });
    } else {
      frase.push(`, ${sentido} ${pct}%`);
    }
    frase.push(` do que ${ref.nome}${corte}.`);
  }

  // Com uma linha só, "foi o que mais subiu" repete a frase de trás.
  if (d.linhas.length < 2) return frase;
  const porDelta = [...d.linhas].sort((a, b) => b.deltaCents - a.deltaCents);
  // De uma devolução no mês passado para nada neste também é "mais", e dizer que
  // subiu uma categoria onde não se gastou nada não se percebia.
  const subiu = porDelta.find((l) => l.currentCents > 0);
  const desceu = porDelta.at(-1);
  if (subiu && subiu.deltaCents > 0) frase.push(` ${maiuscula(subiu.label)} foi o que mais subiu.`);
  else if (desceu && desceu.deltaCents < 0) frase.push(` ${maiuscula(desceu.label)} foi o que mais desceu.`);
  return frase;
}

/** Os nomes que vêm do extrato chegam em minúsculas. */
function maiuscula(s: string): string {
  if (s === "Sem categoria") return "O que está sem categoria";
  return s.charAt(0).toLocaleUpperCase("pt-PT") + s.slice(1);
}

const mediaDe = (n: number) =>
  n === 1 ? "a média do mês anterior" : `a média dos ${n} meses anteriores`;

const SEM_MEDIA = "Ainda não há meses anteriores para fazer uma média.";

/** A conclusão de "Em que gasto", contra a referência escolhida. */
export function conclusaoDoMes(
  c: MonthComparison,
  { hoje, varios }: { hoje: string; varios: boolean },
): Pedaco[] | null {
  if (!c.currentMonth || !c.previousMonth) return null;
  const ym = c.currentMonth;
  const temMes = (m: string) => c.series.some((p) => p.ym === m);
  const homologo = `${Number(ym.slice(0, 4)) - 1}${ym.slice(4)}`;

  const referencias: Record<BaselineMode, Omit<DadosDaFrase["referencia"], "cents">> = {
    previous: {
      nome: `em ${mesPorExtenso(c.previousMonth).split(" de ")[0]}`,
      existe: temMes(c.previousMonth),
      falta: "No mês anterior não há despesas para comparar.",
    },
    average: {
      nome: mediaDe(Math.min(3, c.series.filter((p) => p.ym < ym).length)),
      existe: c.series.some((p) => p.ym < ym),
      falta: SEM_MEDIA,
    },
    yoy: {
      nome: `em ${mesPorExtenso(homologo)}`,
      existe: temMes(homologo),
      falta: `De ${mesPorExtenso(homologo)} não há despesas para comparar.`,
    },
  };

  return fraseDoMes({
    hoje,
    ym,
    varios,
    totalCents: c.currentTotalCents,
    ateAoDia: c.throughDay,
    referencia: { ...referencias[c.baseline], cents: c.baselineTotalCents },
    linhas: c.categories,
  });
}

/**
 * A média com que uma linha se pode comparar.
 *
 * Com o mês a meio é a média só até ao mesmo dia: contra o mês inteiro, todas
 * as categorias desciam até à última semana.
 */
export function mediaComparavel(row: AverageRow, partial: boolean): number {
  return partial ? row.averageToDayCents : row.averageCents;
}

/** A conclusão das Categorias (ou dos comerciantes), contra a média. */
export function conclusaoDasMedias(
  a: AveragesResult,
  { hoje, varios }: { hoje: string; varios: boolean },
): Pedaco[] | null {
  if (!a.currentMonth || !a.total) return null;
  return fraseDoMes({
    hoje,
    ym: a.currentMonth,
    varios,
    totalCents: a.total.currentCents,
    ateAoDia: a.partial ? a.throughDay : null,
    referencia: {
      nome: mediaDe(a.monthsCounted),
      cents: mediaComparavel(a.total, a.partial),
      existe: a.monthsCounted > 0,
      falta: SEM_MEDIA,
    },
    linhas: a.rows.map((r) => ({
      label: r.label,
      currentCents: r.currentCents,
      deltaCents: r.currentCents - mediaComparavel(r, a.partial),
    })),
  });
}

/**
 * A variação de um gasto, para se ler ao lado dele: "↑ 12%".
 *
 * Sem base positiva não há percentagem. Uma média de menos cinco euros (uma
 * devolução) dava "↑ 100%" a uma categoria onde não se gastou nada.
 */
export function variacao(
  atualCents: number,
  baseCents: number,
): { seta: "↑" | "↓" | ""; texto: string; porExtenso: string } {
  const delta = atualCents - baseCents;
  if (atualCents === 0 && baseCents <= 0) return { seta: "", texto: "sem gastos", porExtenso: "sem gastos" };
  if (baseCents <= 0) return { seta: "", texto: "novo", porExtenso: "antes não havia gastos" };
  const pct = Math.round((Math.abs(delta) / baseCents) * 100);
  if (pct === 0) return { seta: "", texto: "igual", porExtenso: "igual" };
  return delta > 0
    ? { seta: "↑", texto: `${pct}%`, porExtenso: `mais ${pct}%` }
    : { seta: "↓", texto: `${pct}%`, porExtenso: `menos ${pct}%` };
}

/**
 * Os meses seguidos entre o primeiro e o último, com zero onde não há despesas.
 *
 * A série dos relatórios só traz meses com registos. Desenhada assim, um
 * verão sem despesas desaparecia e junho ficava encostado a outubro.
 */
export function mesesSeguidos(series: readonly MonthPoint[]): MonthPoint[] {
  const primeiro = series[0];
  const ultimo = series.at(-1);
  if (!primeiro || !ultimo) return [];
  const porMes = new Map(series.map((p) => [p.ym, p]));
  const out: MonthPoint[] = [];
  for (let [a, m] = primeiro.ym.split("-").map(Number) as [number, number]; ; ) {
    const ym = `${a}-${String(m).padStart(2, "0")}`;
    out.push(porMes.get(ym) ?? { ym, label: monthLabel(ym), totalCents: 0 });
    if (ym >= ultimo.ym) return out;
    if (++m > 12) [a, m] = [a + 1, 1];
  }
}

/** O topo do eixo: um número redondo cujo meio também se escreve sem casas. */
export function topoDoEixo(maxCents: number): number {
  const euros = Math.max(maxCents / 100, 2);
  const potencia = 10 ** Math.floor(Math.log10(euros));
  const degrau = [1, 1.5, 2, 3, 4, 5, 6, 8, 10].find(
    (d) => d * potencia >= euros && (d * potencia) % 2 === 0,
  )!;
  return degrau * potencia * 100;
}

/** De que meses se escreve o nome por baixo do gráfico, e onde se escreve o ano. */
export function rotulosDosMeses(yms: readonly string[]): { mes: string | null; ano: string | null }[] {
  const passo = yms.length <= 8 ? 1 : yms.length <= 14 ? 2 : 4;
  const janeiro = yms.findIndex((ym) => ym.endsWith("-01"));
  return yms.map((ym, i) => ({
    // Conta-se do fim: o mês mais recente é o que se procura, e tem sempre nome.
    mes: (yms.length - 1 - i) % passo === 0 ? monthLabel(ym).slice(0, 3) : null,
    // O ano do primeiro mês só se escreve se não for bater no de janeiro.
    ano: ym.endsWith("-01") || (i === 0 && (janeiro === -1 || janeiro > 2)) ? ym.slice(0, 4) : null,
  }));
}

/** A conclusão da Evolução: o costume, e o mês que mais fugiu dele. */
export function conclusaoDaEvolucao(
  meses: readonly MonthPoint[],
  { hoje, varios, emCurso }: { hoje: string; varios: boolean; emCurso: string | null },
): Pedaco[] | null {
  // Um mês a meio puxava a média para baixo e nunca era o mais caro.
  const completos = meses.filter((m) => m.ym !== emCurso);
  if (completos.length < 2) return null;
  const media = Math.round(completos.reduce((s, m) => s + m.totalCents, 0) / completos.length);
  const maior = completos.reduce((a, m) => (m.totalCents > a.totalCents ? m : a));
  return [
    varios ? "Gastaram em média " : "Gastaste em média ",
    { cents: media },
    ` por mês, em ${completos.length} meses${emCurso && completos.length < meses.length ? " completos" : ""}. O mais caro foi ${mesPorExtenso(maior.ym, hoje)}, com `,
    { cents: maior.totalCents },
    ".",
  ];
}

const umaCasa = (n: number) => String(Math.abs(Math.round(n * 10) / 10)).replace(".", ",");

/**
 * A conclusão da Carteira: quanto vale, quanto ganhou, a que está mais exposta.
 *
 * O ganho só se diz quando todas as posições têm custo. Com uma sem custo, o
 * valor dela entrava inteiro como ganho.
 */
export function conclusaoDaCarteira(c: CarteiraPorSetor): Pedaco[] | null {
  const posicoes = c.grupos.flatMap((g) => g.posicoes);
  if (posicoes.length === 0) return null;
  const um = posicoes.length === 1;
  const frase: Pedaco[] = [
    um ? "O teu investimento vale " : `Os ${posicoes.length} investimentos valem `,
    { cents: c.valorTotalCents },
  ];
  const custo = posicoes.reduce((s, p) => s + p.custoCents, 0);
  if (posicoes.every((p) => p.custoCents > 0)) {
    const ganho = ((c.valorTotalCents - custo) / custo) * 100;
    const custaram = um ? "custou" : "custaram";
    frase.push(
      Math.abs(ganho) < 0.05
        ? `, o mesmo que ${custaram}`
        : `, ${ganho > 0 ? "mais" : "menos"} ${umaCasa(ganho)}% do que ${custaram}`,
    );
  }
  frase.push(".");
  if (c.maior && !um) {
    // Com mais por classificar do que no maior setor, o maior pode ser outro.
    const ressalva = c.porClassificarPct > c.maior.pesoPct ? "Do que está classificado, o" : "O";
    frase.push(` ${ressalva} maior setor é ${c.maior.nome}, com ${umaCasa(c.maior.pesoPct)}% do valor.`);
  }
  return frase;
}

/** A conclusão do crescimento do património, só com meses medidos. */
export function conclusaoDoCrescimento(a: AnalisePatrimonio): Pedaco[] | null {
  if (a.mediaMensalCents === null) return null;
  const em = a.mesesMedidos === 1 ? "No mês medido" : `Em ${a.mesesMedidos} meses medidos`;
  const media = a.mediaMensalCents;
  if (media === 0) return [`${em}, o património ficou na mesma.`];
  return [
    `${em}, o património ${media > 0 ? "cresceu" : "desceu"} `,
    { cents: Math.abs(media) },
    a.mesesMedidos === 1 ? "." : " por mês, em média.",
  ];
}
