import Link from "next/link";
import { redirect } from "next/navigation";
import { getSpaceContext } from "@/lib/space";
import { lerAtivos, lerMovimentos, lerSplits } from "@/lib/data/leituras";
import {
  hojeEmPortugal,
  analisarPatrimonio,
  aplicarSplits,
  buildNetWorthSeries,
  type Trade,
} from "@/lib/domain";
import { getNetWorthHistoryCompleto } from "@/lib/services/networth-history-service";
import { AnaliseSetores } from "@/components/AnaliseSetores";
import { CrescimentoDoPatrimonio } from "@/components/relatorios/CrescimentoDoPatrimonio";
import { Cabecalho } from "@/components/ui/Cabecalho";
import { Vazio } from "@/components/ui/Vazio";

/**
 * A carteira: quanto vale, a que está exposta, e como o património cresceu.
 *
 * O título é o do menu. Chamava-se "Património", que é o nome da secção do
 * lado, e quem carregava em "Carteira" achava que tinha ido parar a outro sítio.
 *
 * **A separação da Análise em duas.** As despesas e o património respondem a
 * perguntas diferentes — "em que gasto" e "o que tenho a crescer" — e estavam
 * na mesma secção, o que fazia a segunda não existir: quem entrava na Análise
 * via só despesas.
 *
 * **A distinção que dá valor a esta página.** A linha do gráfico a subir não
 * diz de onde veio a subida, e são duas coisas diferentes: pôr dinheiro de lado
 * e o dinheiro que lá está valorizar. Num mês bom de bolsa a linha sobe sem
 * ninguém ter feito nada, e lê-se como mérito próprio.
 */
export async function AnalisePatrimonioContent() {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") redirect("/despesas");

  const hoje = hojeEmPortugal();
  // As três leituras vão juntas (eram quatro em fila indiana) e passam-se à
  // reconstrução como `jaLidos` — sem isto, o histórico voltava a lê-las todas
  // por dentro. E vêm pelas leituras memoizadas, partilhadas com o resto do
  // render.
  const [bens, movimentos, splits] = await Promise.all([
    lerAtivos(ctx.space.id).catch(() => []),
    lerMovimentos(ctx.space.id).catch(() => []),
    lerSplits(ctx.space.id).catch(() => []),
  ]);
  const historico = await getNetWorthHistoryCompleto(ctx.space.id, hoje, {
    stored: bens,
    trades: movimentos,
    splits,
  }).catch(() => null);

  // Os desdobramentos não mexem em dinheiro nenhum, mas aplicam-se à mesma:
  // esta página tem de contar a mesma história que as outras.
  const porBem = new Map<string, Trade[]>();
  for (const t of movimentos) porBem.set(t.assetId, [...(porBem.get(t.assetId) ?? []), t as Trade]);
  const ajustados: Trade[] = [];
  /**
   * Os mesmos movimentos, indexados por bem. A leitura por setor tem de contar
   * a mesma história que o resto da app — duas contagens diferentes da mesma
   * posição em dois ecrãs fazem quem vê os dois concluir, com razão, que um
   * deles está avariado. Enche-se aqui porque `aplicarSplits` devolve
   * movimentos de domínio, que já não sabem a que bem pertencem.
   */
  const ajustadosPorBem = new Map<string, Trade[]>();
  for (const [assetId, lista] of porBem) {
    const doBem = aplicarSplits(lista, splits.filter((s) => s.assetId === assetId));
    ajustadosPorBem.set(assetId, doBem);
    ajustados.push(...doBem);
  }

  const serie = historico ? buildNetWorthSeries(historico) : null;
  const analise = analisarPatrimonio(
    (serie?.points ?? []).map((p) => ({
      mes: p.onDate.slice(0, 7),
      netCents: p.netCents,
      estimado: p.estimado,
    })),
    ajustados,
  );

  const temInvestimentos = bens.some((b) => b.kind === "investimento");

  return (
    <div className="space-y-6">
      <Cabecalho titulo="Carteira" />

      {/* Os setores leem-se com zero meses de histórico, e por isso não esperam
          pelo crescimento, que precisa de dois meses medidos. */}
      {temInvestimentos ? (
        <AnaliseSetores stored={bens} tradesByAsset={ajustadosPorBem} />
      ) : (
        <Vazio
          icone="patrimonio"
          titulo="Ainda não há investimentos"
          acao={
            <Link href="/patrimonio/ativos" className="btn-primary">
              Ir aos ativos
            </Link>
          }
        >
          Quando registares ações ou fundos, vês aqui a que setores o dinheiro está exposto e o que
          cada um rendeu.
        </Vazio>
      )}

      <CrescimentoDoPatrimonio analise={analise} />
    </div>
  );
}
