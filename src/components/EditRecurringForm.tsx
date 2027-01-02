"use client";

import { useFormState, useFormStatus } from "react-dom";
import { updateRecurringAction } from "@/app/(app)/actions/recorrentes";
import type { ActionState } from "@/app/(app)/actions/_tipos";
import {
  CamposDaRecorrente,
  type OpcaoRecorrente,
  type RecurringEditInitial,
} from "./CamposDaRecorrente";

const empty: ActionState = {};

export function EditRecurringForm({
  id,
  categories,
  members,
  initial,
  aoGravar,
  aoCancelar,
}: {
  id: string;
  categories: OpcaoRecorrente[];
  members: OpcaoRecorrente[];
  initial: RecurringEditInitial;
  /** Fecha a folha e diz na linha que ficou gravado. */
  aoGravar: (mensagem: string) => void;
  aoCancelar: () => void;
}) {
  const [state, action] = useFormState(async (antes: ActionState, dados: FormData) => {
    const r = await updateRecurringAction(antes, dados);
    if (r.ok) {
      aoGravar(
        dados.get("applyScope") === "all"
          ? "Alterações guardadas, também nas despesas já registadas."
          : "Alterações guardadas. Valem para as próximas despesas.",
      );
    }
    return r;
  }, empty);

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="id" value={id} />
      <CamposDaRecorrente uid={id} categories={categories} members={members} initial={initial} />

      {/* Alcance da edição: só futuras ou também as já registadas. */}
      <fieldset>
        <legend className="label">A que despesas se aplica</legend>
        <div className="space-y-1">
          <label className="flex min-h-[2.5rem] items-start gap-3 py-1 text-sm">
            <input type="radio" name="applyScope" value="future" defaultChecked className="mt-0.5 h-4 w-4 shrink-0 accent-marca" />
            <span>
              <span className="text-fg">Só às próximas</span>
              <span className="block text-[0.8125rem] text-fg-muted">As já registadas ficam como estão.</span>
            </span>
          </label>
          <label className="flex min-h-[2.5rem] items-start gap-3 py-1 text-sm">
            <input type="radio" name="applyScope" value="all" className="mt-0.5 h-4 w-4 shrink-0 accent-marca" />
            <span>
              <span className="text-fg">Também às já registadas</span>
              {/* Num valor fixo o montante das antigas muda mesmo; dizer que
                  nunca mudava era verdade só para as variáveis. */}
              <span className="block text-[0.8125rem] text-fg-muted">
                Muda o nome, a categoria, quem pagou e a divisão das que vieram desta recorrente, e o
                valor se for fixo. Os valores reais que confirmaste não mudam.
              </span>
            </span>
          </label>
        </div>
      </fieldset>

      {state.error ? (
        <p role="alert" className="rounded-inner border border-debt/30 bg-debt/10 px-4 py-3 text-sm text-debt">
          {state.error}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <SaveButton />
        <button type="button" onClick={aoCancelar} className="btn-ghost">Cancelar</button>
      </div>
    </form>
  );
}

function SaveButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary">
      {pending ? "A guardar…" : "Guardar alterações"}
    </button>
  );
}
