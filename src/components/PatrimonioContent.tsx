import { FireCalculator } from "@/components/FireCalculator";
import { PlanoAviso } from "@/components/PlanoAviso";
import { AtivosPatrimonio } from "./patrimonio/AtivosPatrimonio";
import { DividasPatrimonio } from "./patrimonio/DividasPatrimonio";
import { ResumoPatrimonio } from "./patrimonio/ResumoPatrimonio";
import { lerPatrimonio, type PatrimonioView } from "./patrimonio/dados";

export type { PatrimonioView };

/**
 * Conteúdo do património, dividido em vistas.
 *
 * São perguntas diferentes e não se leem bem à mistura: quanto tenho ao todo,
 * o que tenho, o que devo, e para onde isto vai dar. Cada uma tem o seu
 * ficheiro em `patrimonio/`; a leitura e as contas são uma só, em `dados.ts`,
 * para dois ecrãs nunca discordarem sobre a mesma posição.
 */
export async function PatrimonioContent({
  view,
  foco,
}: {
  view: PatrimonioView;
  /** O foco vindo do endereço, ainda por validar. Só o resumo o usa. */
  foco?: string;
}) {
  const d = await lerPatrimonio(view, foco);

  return (
    <div className="space-y-6">
      <PlanoAviso spaceId={d.ctx.space.id} plan={d.ctx.space.plan} kind="assets" />
      {view === "resumo" ? <ResumoPatrimonio d={d} /> : null}
      {view === "ativos" ? <AtivosPatrimonio d={d} /> : null}
      {view === "dividas" ? <DividasPatrimonio d={d} /> : null}
      {view === "fire" ? (
        <FireCalculator
          netWorthCents={d.net.netCents}
          suggestedAnnualExpensesCents={d.monthlyAverage * 12}
        />
      ) : null}
    </div>
  );
}
