"use client";

import { useFormState } from "react-dom";
import { renameSpaceAction } from "@/app/(app)/actions/ambientes";
import type { ActionState } from "@/app/(app)/actions/_tipos";
import { BotaoDeEnvio } from "./BotaoDeEnvio";

const empty: ActionState = {};

export function RenameSpaceForm({ currentName }: { currentName: string }) {
  const [state, action] = useFormState(renameSpaceAction, empty);

  return (
    <form action={action} className="space-y-4">
      <div>
        <label className="label" htmlFor="space-name">Nome do ambiente</label>
        <input
          id="space-name"
          name="name"
          required
          maxLength={80}
          defaultValue={currentName}
          className="input"
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <BotaoDeEnvio aEnviar="A guardar…">Guardar nome</BotaoDeEnvio>
        {state.error ? <p role="alert" className="text-sm text-debt">{state.error}</p> : null}
        {state.ok ? <p role="status" className="text-sm text-fg">Nome guardado.</p> : null}
      </div>
    </form>
  );
}
