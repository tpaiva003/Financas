"use client";

import { useFormState } from "react-dom";
import { transferBalanceToSpaceAction } from "@/app/(app)/actions/acertos";
import type { ActionState } from "@/app/(app)/actions/_tipos";
import { BotaoDeEnvio } from "./BotaoDeEnvio";

const empty: ActionState = {};

export function TransferBalanceForm({
  spaces,
  balanceLabel,
}: {
  spaces: { id: string; name: string }[];
  balanceLabel: string;
}) {
  const [state, action] = useFormState(transferBalanceToSpaceAction, empty);

  return (
    <form action={action} className="flex flex-col gap-4">
      <p className="text-sm text-fg-muted">
        Em vez de pagar, passa o saldo atual (<span className="dinheiro">{balanceLabel}</span>) para outro
        ambiente com as mesmas pessoas. Aqui fica acertado, e lá aparece como despesa.
      </p>
      <div>
        <label className="label" htmlFor="ambiente-destino">Para que ambiente</label>
        <select id="ambiente-destino" name="targetSpaceId" required defaultValue="" className="select">
          <option value="" disabled>
            Escolhe o ambiente
          </option>
          {spaces.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
      {state.error ? (
        <p role="alert" className="rounded-xl border border-debt/30 bg-debt/10 px-4 py-3 text-sm text-debt">
          {state.error}
        </p>
      ) : null}
      <BotaoDeEnvio aEnviar="A transferir…" className="btn-secondary self-start">Transferir saldo</BotaoDeEnvio>
    </form>
  );
}
