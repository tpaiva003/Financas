"use client";

import { useFormState, useFormStatus } from "react-dom";
import { confirmRecurringExpenseAction } from "@/app/(app)/actions/recorrentes";
import type { ActionState } from "@/app/(app)/actions/_tipos";
import { quantos } from "@/lib/texto";
import { AvisoAqui, useAvisos } from "./AvisoGravado";

export interface PendingItem {
  id: string;
  description: string;
  dia: string;
  payerName: string;
  estimate: string; // valor pré-preenchido (ex.: "12,34") ou ""
}

const empty: ActionState = {};

export function PendingRecurring({ items }: { items: PendingItem[] }) {
  // A confirmada sai da lista, e a última leva o cartão com ela: o aviso fica.
  if (items.length === 0) return <AvisoAqui lugar="por-confirmar" />;
  return (
    <section className="card p-5" aria-labelledby="por-confirmar">
      <h2 id="por-confirmar" className="font-display text-lg font-semibold tracking-tight">
        Falta o valor de {quantos(items.length, "despesa")}
      </h2>
      <p className="mt-0.5 text-sm text-fg-muted">
        {items.length === 1 ? "Só entra no saldo" : "Só entram no saldo"} depois de dizeres quanto
        foi.
      </p>
      <AvisoAqui lugar="por-confirmar" className="mt-3" />
      <ul className="mt-2 divide-y divide-hair2">
        {items.map((it) => (
          <PendingRow key={it.id} item={it} />
        ))}
      </ul>
    </section>
  );
}

function PendingRow({ item }: { item: PendingItem }) {
  const { avisar } = useAvisos();
  const [state, action] = useFormState(async (antes: ActionState, dados: FormData) => {
    const r = await confirmRecurringExpenseAction(antes, dados);
    if (r.ok) avisar("por-confirmar", `${item.description}: valor confirmado. Já conta no saldo.`);
    return r;
  }, empty);
  return (
    <li className="py-3 last:pb-0">
      <div className="flex flex-col gap-x-6 gap-y-2 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-[0.9375rem] font-medium text-fg">{item.description}</p>
          <p className="mt-0.5 text-[0.8125rem] text-fg-muted">
            {item.dia} · paga {item.payerName}
          </p>
        </div>
        <form action={action} className="flex items-end gap-2">
          <input type="hidden" name="id" value={item.id} />
          <div className="min-w-0 flex-1 sm:w-36 sm:flex-none">
            <label className="label" htmlFor={`amt-${item.id}`}>Quanto foi (€)</label>
            <input
              id={`amt-${item.id}`}
              name="amount"
              inputMode="decimal"
              required
              key={`est:${item.id}:${item.estimate}`}
              defaultValue={item.estimate}
              placeholder="0,00"
              className="input tnum"
            />
          </div>
          <ConfirmButton nome={item.description} />
        </form>
      </div>
      {state.error ? <p role="alert" className="mt-2 text-[0.8125rem] text-debt">{state.error}</p> : null}
    </li>
  );
}

function ConfirmButton({ nome }: { nome: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-label={`Confirmar o valor de ${nome}`} className="btn-secondary shrink-0">
      {pending ? "Um momento…" : "Confirmar"}
    </button>
  );
}
