"use client";

import { useFormState } from "react-dom";
import { createSpaceAction } from "@/app/(app)/actions/ambientes";
import type { ActionState } from "@/app/(app)/actions/_tipos";
import { BotaoDeEnvio } from "./BotaoDeEnvio";

const initial: ActionState = {};

export function CreateSpaceForm() {
  const [state, action] = useFormState(createSpaceAction, initial);

  return (
    <form action={action} className="card flex flex-col gap-5 p-5 sm:p-6">
      <div>
        <label className="label" htmlFor="name">Nome do ambiente</label>
        <input
          id="name"
          name="name"
          type="text"
          required
          maxLength={60}
          placeholder="Ex.: Viagens com a mãe"
          className="input"
        />
      </div>

      <div>
        <label className="label" htmlFor="members">Com quem divides (opcional)</label>
        <textarea
          id="members"
          name="members"
          rows={3}
          maxLength={400}
          placeholder={"Mãe\nIrmão"}
          className="input resize-none"
          aria-describedby="members-nota"
        />
        <p id="members-nota" className="mt-1.5 text-[0.8125rem] text-fg-muted">
          Um nome por linha. Tu já entras. Os convites por email fazem-se depois.
        </p>
      </div>

      {state.error ? (
        <p role="alert" className="rounded-xl border border-debt/30 bg-debt/10 px-4 py-3 text-sm text-debt">
          {state.error}
        </p>
      ) : null}

      <BotaoDeEnvio aEnviar="A criar…" className="btn-primary sm:self-start">
        Criar ambiente
      </BotaoDeEnvio>
    </form>
  );
}
