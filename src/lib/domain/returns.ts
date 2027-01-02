/**
 * Rentabilidade de uma carteira que recebe reforços ao longo do tempo.
 *
 * Há duas perguntas diferentes, e confundi-las é o erro mais comum a falar de
 * investimentos:
 *
 * 1. **Quanto rendeu o MEU dinheiro?** Depende de quando o meti. Quem reforçou
 *    muito mesmo antes de uma subida ganhou mais do que quem reforçou depois,
 *    com exatamente os mesmos fundos. Responde-se com a TIR (taxa interna de
 *    rentabilidade, ou XIRR): a taxa anual que faz as entradas e saídas datadas
 *    baterem certo com o valor de hoje.
 *
 * 2. **O investimento foi bom?** Aqui os reforços são ruído. Quem escolheu bem
 *    não fica pior por ter tido menos dinheiro para investir no início. Responde-se
 *    com a rentabilidade ponderada no tempo (TWR), que divide o período em
 *    troços entre movimentos e multiplica os seus crescimentos, anulando o
 *    efeito de quando entrou dinheiro.
 *
 * **É a TWR que se compara com um índice.** Um índice não tem reforços: comparar
 * a TIR da carteira com a variação do S&P 500 é comparar coisas diferentes, e dá
 * sempre a conclusão errada quando houve reforços grandes perto do fim.
 *
 * Para responder a "e se eu tivesse metido este dinheiro no índice?", há a
 * `simulateBenchmark`, que aplica AS MESMAS entradas, NAS MESMAS datas, ao
 * índice. Essa sim é uma comparação justa em euros.
 *
 * Lógica pura, sem acesso a dados.
 */

/** Movimento de dinheiro. Positivo = entrou para a carteira (compra). */
export interface CashFlow {
  /** "YYYY-MM-DD". */
  date: string;
  /** Cêntimos. Positivo = investiu, negativo = levantou. */
  amountCents: number;
}

const DAY_MS = 86_400_000;

function toTime(date: string): number {
  return new Date(`${date.slice(0, 10)}T00:00:00Z`).getTime();
}

function yearsBetween(from: string, to: string): number {
  return (toTime(to) - toTime(from)) / (365.25 * DAY_MS);
}

/**
 * TIR anualizada (XIRR): a taxa que torna o valor atual dos fluxos igual a zero.
 *
 * Resolve-se por bissecção em vez de Newton-Raphson: é mais lento e não
 * interessa nada a esta escala, mas não diverge com fluxos irregulares, que é
 * precisamente o caso de quem reforça quando pode.
 *
 * Devolve a taxa em percentagem (7.4 = 7,4% ao ano), ou null quando não há
 * resposta possível.
 */
export function xirr(flows: CashFlow[], finalValueCents: number, valueDate: string): number | null {
  const all: CashFlow[] = [...flows, { date: valueDate, amountCents: -finalValueCents }];
  if (all.length < 2) return null;

  const sorted = [...all].sort((a, b) => toTime(a.date) - toTime(b.date));
  const start = sorted[0]!.date;

  // Sem sinais opostos não há taxa que zere a conta.
  const hasPositive = sorted.some((f) => f.amountCents > 0);
  const hasNegative = sorted.some((f) => f.amountCents < 0);
  if (!hasPositive || !hasNegative) return null;

  const npv = (rate: number): number =>
    sorted.reduce((sum, f) => {
      const t = yearsBetween(start, f.date);
      return sum + f.amountCents / Math.pow(1 + rate, t);
    }, 0);

  // Perder tudo é -100%; acima de 1000% ao ano não é um número útil.
  let low = -0.9999;
  let high = 10;
  let fLow = npv(low);
  let fHigh = npv(high);
  if (Number.isNaN(fLow) || Number.isNaN(fHigh)) return null;
  if (fLow * fHigh > 0) return null;
  // Comprado e avaliado no mesmo dia: não passou tempo, qualquer taxa zera a
  // conta, e a bissecção devolvia uma ao calhas (450% ao ano numa compra de hoje).
  if (yearsBetween(start, sorted.at(-1)!.date) <= 0) return null;

  for (let i = 0; i < 200; i++) {
    const mid = (low + high) / 2;
    const fMid = npv(mid);
    // Pára pela taxa e não por "falta menos de um cêntimo": em poucos dias, ou
    // com pouco dinheiro, há muitas taxas diferentes a menos de um cêntimo.
    if (fMid === 0 || high - low < 1e-9) return mid * 100;
    if (fLow * fMid < 0) {
      high = mid;
      fHigh = fMid;
    } else {
      low = mid;
      fLow = fMid;
    }
  }
  return ((low + high) / 2) * 100;
}

/** Fotografia do valor da carteira num momento, com o movimento desse dia. */
export interface ValuePoint {
  date: string;
  /** Valor da carteira NO FIM do dia, já com o movimento incluído. */
  valueCents: number;
  /** Dinheiro que entrou (ou saiu) nesse dia. */
  flowCents: number;
}

/**
 * Rentabilidade ponderada no tempo (TWR), em percentagem.
 *
 * Divide o período nos troços entre movimentos e multiplica os crescimentos de
 * cada um. Um reforço aumenta o valor da carteira sem ser lucro, e é isso que
 * esta conta desconta.
 */
export function timeWeightedReturn(points: ValuePoint[]): number | null {
  if (points.length < 2) return null;
  const sorted = [...points].sort((a, b) => toTime(a.date) - toTime(b.date));

  let growth = 1;
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1]!;
    const cur = sorted[i]!;
    /**
     * Dois pontos no mesmo dia não são um troço: não passou tempo nenhum, e
     * sem tempo não há rentabilidade nenhuma para medir.
     *
     * É o par que o `positionValuePoints` emite em cada dia de movimento — um
     * a fechar o troço anterior, outro a aplicar o movimento — e o cabeçalho
     * dele diz que o segundo "nunca inventa rentabilidade". Só que inventava:
     * numa venda TOTAL executada 0,1% abaixo do fecho, o valor final é zero e
     * a base fica esse resto de cêntimos, o que dá **-100%** num investimento
     * que ganhou. De que lado do fecho caiu a execução decidia entre +100% e
     * -100%.
     */
    if (cur.date === prev.date) continue;

    // O valor de partida do troço inclui o dinheiro que entrou no início dele.
    const base = prev.valueCents + cur.flowCents;
    if (base <= 0) continue; // troço sem capital investido: não diz nada
    growth *= cur.valueCents / base;
  }
  return (growth - 1) * 100;
}

/** Anualiza uma rentabilidade total ao longo de um período. */
export function annualize(totalReturnPct: number, from: string, to: string): number | null {
  const years = yearsBetween(from, to);
  if (years <= 0) return null;
  const total = 1 + totalReturnPct / 100;
  if (total <= 0) return null;
  return (Math.pow(total, 1 / years) - 1) * 100;
}

export interface BenchmarkComparison {
  /**
   * O que o mesmo dinheiro valeria hoje no índice: as unidades que sobraram
   * **mais o dinheiro que se foi tirando** (ver `withdrawnCents`).
   */
  benchmarkValueCents: number;
  /**
   * Total **posto**, e não o posto menos o tirado.
   *
   * Era líquido, e isso fazia duas coisas más de uma vez: numa carteira que
   * vendeu mais do que comprou dava zero ou negativo, e as duas percentagens
   * desapareciam por divisão impossível; numa que vendeu quase tudo dava um
   * denominador minúsculo e percentagens de centenas por cento.
   */
  investedCents: number;
  /**
   * O que a carteira vale hoje: as posições abertas **mais o dinheiro que
   * voltou** das vendas e dos dividendos. É o par do `benchmarkValueCents`, e
   * tem de incluir o mesmo para os dois serem comparáveis.
   */
  portfolioValueCents: number;
  /** Dinheiro que saiu do investimento — vendas e dividendos — pelo caminho. */
  withdrawnCents: number;
  /** Carteira menos índice. Positivo = bateste o índice. */
  differenceCents: number;
  /** Rentabilidade da carteira sobre o investido, em percentagem. */
  portfolioReturnPct: number | null;
  benchmarkReturnPct: number | null;
}

/**
 * Compara a carteira com um índice, aplicando-lhe OS MESMOS reforços NAS MESMAS
 * datas.
 *
 * É esta a comparação honesta. Dizer "o S&P 500 subiu 20% e eu subi 8%" ignora
 * que a maior parte do dinheiro pode ter entrado no último mês, e nesse caso os
 * 20% do índice nunca estiveram disponíveis para esse dinheiro.
 *
 * ## O dinheiro que sai tem de aparecer dos dois lados
 *
 * As vendas e os dividendos são fluxos negativos: tiram unidades ao índice tal
 * como tiraram dinheiro à carteira. Só que a carteira **recebeu esse dinheiro**
 * e o índice, na conta antiga, não recebia nada — o valor dele era só o das
 * unidades que sobravam.
 *
 * Numa carteira que bate o índice e realiza o ganho, isso rebenta: vender por
 * 20 000 € o que custou 10 000 € tira ao índice mais unidades do que lá tinham
 * entrado, e o "valor no índice" sai **negativo**. Não é um caso exótico — é o
 * caso bom, o de quem ganhou. Com posições fechadas na carteira, acontece.
 *
 * Somar o dinheiro retirado aos dois lados devolve os dois números ao mundo
 * real. **A diferença entre eles não muda** (é a mesma parcela dos dois lados),
 * e por isso o "estás atrás X €" que já se mostrava estava certo — o que estava
 * errado eram os dois valores de que ele saía.
 *
 * @param prices cotações do índice por data, em cêntimos.
 * @param portfolioValueCents valor das posições **abertas**. O dinheiro que já
 *   voltou é somado aqui dentro, a partir dos próprios fluxos.
 */
export function simulateBenchmark(
  flows: CashFlow[],
  prices: Record<string, number>,
  portfolioValueCents: number,
  valueDate: string,
): BenchmarkComparison | null {
  const finalPrice = priceOn(prices, valueDate);
  if (finalPrice === null || finalPrice <= 0) return null;

  let units = 0;
  let investedCents = 0;
  let withdrawnCents = 0;

  for (const f of [...flows].sort((a, b) => toTime(a.date) - toTime(b.date))) {
    const price = priceOn(prices, f.date);
    /**
     * Um reforço que o índice não sabe cotar invalida a comparação inteira.
     *
     * Isto fazia `continue`: saltava o reforço **e** o dinheiro dele, mas
     * mantinha o valor da carteira por inteiro. Com uma série que só começa em
     * 2024, dez mil euros investidos em 2020 desapareciam do denominador e uma
     * carteira de 25 000 sobre 20 000 investidos — 25% — era apresentada como
     * 150%. Não havia nada no ecrã a dizer que faltava metade das entradas.
     *
     * Sem comparação é melhor do que com uma comparação errada: quem lê um
     * número destes não tem como desconfiar dele.
     */
    if (price === null || price <= 0) return null;
    units += f.amountCents / price;
    if (f.amountCents >= 0) investedCents += f.amountCents;
    else withdrawnCents += -f.amountCents;
  }

  // As unidades que sobraram, mais o dinheiro que se foi tirando pelo caminho.
  const benchmarkTotalCents = Math.round(units * finalPrice) + withdrawnCents;
  const portfolioTotalCents = portfolioValueCents + withdrawnCents;

  return {
    benchmarkValueCents: benchmarkTotalCents,
    investedCents,
    portfolioValueCents: portfolioTotalCents,
    withdrawnCents,
    differenceCents: portfolioTotalCents - benchmarkTotalCents,
    portfolioReturnPct:
      investedCents > 0 ? ((portfolioTotalCents - investedCents) / investedCents) * 100 : null,
    benchmarkReturnPct:
      investedCents > 0 ? ((benchmarkTotalCents - investedCents) / investedCents) * 100 : null,
  };
}

/**
 * Quantos dias se aceita arrastar um fecho para trás.
 *
 * Um fim de semana são dois dias; um Natal com feriados a calhar mal chega aos
 * cinco. Dez é folgado para qualquer buraco real de negociação e curto para
 * qualquer outra coisa.
 */
const DIAS_DE_FOLGA = 10;

/**
 * Cotação numa data. Se não houver (fim de semana, feriado), usa a última
 * anterior, que é o que qualquer corretora faz.
 *
 * **Mas não indefinidamente.** Sem `maxDias`, uma série que acaba em 2022
 * avaliava um movimento de 2025 ao preço de 2022 e devolvia uma rentabilidade
 * com ar de resposta — sem aviso nenhum. O `positionValuePoints` prometia no
 * cabeçalho recusar-se nesse caso e não recusava: era esta função a arrastar o
 * último fecho para sempre que tornava a promessa impossível de cumprir.
 *
 * Com `maxDias`, um fecho velho de mais deixa de servir e quem chama pode
 * mesmo recusar.
 */
export function priceOn(
  prices: Record<string, number>,
  date: string,
  maxDias?: number,
): number | null {
  const target = date.slice(0, 10);
  if (prices[target] !== undefined) return prices[target]!;
  const earlier = Object.keys(prices)
    .filter((d) => d <= target)
    .sort();
  const last = earlier.at(-1);
  if (last === undefined) return null;
  if (typeof maxDias === "number") {
    const dias = (toTime(target) - toTime(last)) / 86_400_000;
    if (dias > maxDias) return null;
  }
  return prices[last]!;
}

export { DIAS_DE_FOLGA };
