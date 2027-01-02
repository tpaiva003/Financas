"use client";

import { useFormState, useFormStatus } from "react-dom";
import { createSettlementAction } from "@/app/(app)/actions/acertos";
import type { ActionState } from "@/app/(app)/actions/_tipos";

interface MemberOpt {
  id: string;
  name: string;
}

const initial: ActionState = {};

/**
 * O acerto escrito à mão: outro valor, outras pessoas, outra data.
 *
 * O caso normal não passa por aqui, passa pelo `RegistarPagamento`.
 */
export function SettlementForm({
  members,
  today,
  suggested,
}: {
  members: MemberOpt[];
  today: string;
  /** O valor vem escrito com vírgula, como a pessoa o escreveria. */
  suggested: { fromUserId: string; toUserId: string; amount: string } | null;
}) {
  const [state, formAction] = useFormState(createSettlementAction, initial);

  return (
    <form action={formAction} className="space-y-4">
      {state.error ? (
        <p role="alert" className="rounded-xl border border-debt/30 bg-debt/10 px-4 py-3 text-sm text-debt">
          {state.error}
        </p>
      ) : null}

      <div className="grid gap-4 min-[360px]:grid-cols-2">
        <div>
          <label className="label" htmlFor="fromUserId">Quem paga</label>
          <select id="fromUserId" name="fromUserId" className="select" defaultValue={suggested?.fromUserId ?? members[0]?.id}>
            {members.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="toUserId">Quem recebe</label>
          <select id="toUserId" name="toUserId" className="select" defaultValue={suggested?.toUserId ?? members[1]?.id}>
            {members.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-4 min-[360px]:grid-cols-2">
        <div>
          <label className="label" htmlFor="amount">Valor (€)</label>
          <input id="amount" autoComplete="off" name="amount" type="text" inputMode="decimal" required defaultValue={suggested?.amount ?? ""} placeholder="0,00" className="input tnum" />
        </div>
        <div>
          <label className="label" htmlFor="date">Data</label>
          <input id="date" name="date" type="date" defaultValue={today} required className="input" />
        </div>
      </div>

      <div>
        <label className="label" htmlFor="note">Nota (opcional)</label>
        <input id="note" name="note" type="text" placeholder="Ex.: acerto de junho" className="input" />
      </div>

      <SubmitButton />
    </form>
  );
}

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary w-full">
      {pending ? "A registar…" : "Registar pagamento"}
    </button>
  );
}
