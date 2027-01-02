/** Os rendimentos arrumados por mês, e quanto costuma entrar. Lógica pura. */

interface Entrada {
  amountCents: number;
  /** "YYYY-MM-DD". */
  date: string;
}

export interface MesDeRendimentos<T> {
  /** "YYYY-MM". */
  mes: string;
  totalCents: number;
  itens: T[];
}

/** Do mês mais recente para o mais antigo, e o mesmo dentro de cada mês. */
export function rendimentosPorMes<T extends Entrada>(lista: readonly T[]): MesDeRendimentos<T>[] {
  const meses = new Map<string, MesDeRendimentos<T>>();
  for (const i of [...lista].sort((a, b) => b.date.localeCompare(a.date))) {
    const mes = i.date.slice(0, 7);
    const grupo = meses.get(mes) ?? { mes, totalCents: 0, itens: [] };
    grupo.totalCents += i.amountCents;
    grupo.itens.push(i);
    meses.set(mes, grupo);
  }
  return [...meses.values()];
}

/** Meses entre dois "YYYY-MM" (b menos a). */
function distancia(a: string, b: string): number {
  const [ya, ma] = a.split("-").map(Number);
  const [yb, mb] = b.split("-").map(Number);
  return (yb! - ya!) * 12 + (mb! - ma!);
}

/**
 * Quanto entra por mês, em média, nos últimos meses completos (até `maximo`).
 *
 * **O mês a decorrer fica de fora:** no dia 2 ainda não entrou o ordenado, e
 * contá-lo baixava a média a toda a gente no princípio de cada mês. **Um mês
 * sem nada no meio conta como zero**, porque foi isso que entrou. Antes do
 * primeiro registo não se sabe, e não se conta. `semNada` diz quantos são, porque
 * também pode ser alguém que deixou de registar, e isso tem de se ver ao lado do
 * número.
 *
 * Null quando ainda não há nenhum mês completo.
 */
export function mediaMensalDeRendimento(
  lista: readonly Entrada[],
  mesAtual: string,
  maximo = 12,
): { mediaCents: number; meses: number; semNada: number } | null {
  let primeiro: string | null = null;
  let soma = 0;
  const comRegisto = new Set<string>();
  for (const i of lista) {
    const mes = i.date.slice(0, 7);
    const ha = distancia(mes, mesAtual);
    if (ha < 1) continue;
    if (primeiro === null || mes < primeiro) primeiro = mes;
    if (ha <= maximo) {
      soma += i.amountCents;
      comRegisto.add(mes);
    }
  }
  if (primeiro === null) return null;
  const meses = Math.min(maximo, distancia(primeiro, mesAtual));
  return { mediaCents: Math.round(soma / meses), meses, semNada: meses - comRegisto.size };
}
