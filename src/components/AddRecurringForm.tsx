"use client";

import { useFormState, useFormStatus } from "react-dom";
import { createRecurringAction } from "@/app/(app)/actions/recorrentes";
import type { ActionState } from "@/app/(app)/actions/_tipos";
import { CamposDaRecorrente, type OpcaoRecorrente } from "./CamposDaRecorrente";

const initial: ActionState = {};

/** O que um exemplo do ecrã vazio já traz preenchido. */
export interface ExemploDeRecorrente {
  description: string;
  valueType: "fixed" | "variable";
}

export function AddRecurringForm({
  categories,
  members,
  currentMemberId,
  today,
  exemplo,
  aoGravar,
}: {
  categories: OpcaoRecorrente[];
  members: OpcaoRecorrente[];
  currentMemberId: string;
  today: string;
  exemplo?: ExemploDeRecorrente;
  /** Fecha a folha e diz na página que ficou gravado. */
  aoGravar: (mensagem: string) => void;
}) {
  // Aqui e não num efeito: criar a primeira troca o ecrã vazio pela lista, e
  // este formulário pode já não estar montado para o correr.
  const [state, action] = useFormState(async (antes: ActionState, dados: FormData) => {
    const r = await createRecurringAction(antes, dados);
    if (r.ok) aoGravar(`Guardado: ${String(dados.get("description") ?? "").trim()} passa a repetir-se.`);
    return r;
  }, initial);

  return (
    <form action={action} className="space-y-5">
      <CamposDaRecorrente
        uid="nova"
        categories={categories}
        members={members}
        initial={{
          description: exemplo?.description ?? "",
          amount: "",
          valueType: exemplo?.valueType ?? "fixed",
          frequency: "monthly",
          nextDate: today,
          endDate: "",
          categoryId: "",
          payerId: currentMemberId,
          splitType: "EQUAL",
          percentA: 50,
          soleId: members[0]?.id ?? "",
        }}
      />

      {/* Ao pé do botão: no fim de uma folha comprida, um erro no topo não se via. */}
      {state.error ? (
        <p role="alert" className="rounded-inner border border-debt/30 bg-debt/10 px-4 py-3 text-sm text-debt">
          {state.error}
        </p>
      ) : null}
      <SubmitButton />
    </form>
  );
}

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary w-full">
      {pending ? "A criar…" : "Criar recorrente"}
    </button>
  );
}
