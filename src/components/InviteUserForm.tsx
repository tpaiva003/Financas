"use client";

import { useId } from "react";
import { useFormState } from "react-dom";
import { inviteUserAction } from "@/app/(app)/actions/conta";
import type { ActionState } from "@/app/(app)/actions/_tipos";
import { BotaoDeEnvio } from "./BotaoDeEnvio";

const empty: ActionState = {};

/**
 * Convida alguém para experimentar com conta independente. Pode vir
 * pré-preenchido a partir de uma mensagem de contacto.
 */
export function InviteUserForm({
  defaultName = "",
  defaultEmail = "",
}: {
  defaultName?: string;
  defaultEmail?: string;
}) {
  const [state, action] = useFormState(inviteUserAction, empty);
  const id = useId();

  if (state.ok) {
    return (
      <p role="status" className="painel break-words text-sm text-fg">
        {state.message ?? "Convite enviado."}
      </p>
    );
  }

  return (
    <form action={action} className="space-y-4">
      <p className="text-sm text-fg-muted">
        A pessoa recebe um email para escolher a palavra-chave e fica com uma conta só dela. Tu não
        vês as contas dela, nem ela as tuas.
      </p>
      <div>
        <label className="label" htmlFor={`${id}-nome`}>Nome</label>
        <input
          id={`${id}-nome`}
          name="name"
          required
          maxLength={80}
          defaultValue={defaultName}
          className="input"
        />
      </div>
      <div>
        <label className="label" htmlFor={`${id}-email`}>Email</label>
        <input
          id={`${id}-email`}
          name="email"
          type="email"
          required
          defaultValue={defaultEmail}
          placeholder="email@exemplo.pt"
          className="input"
        />
      </div>
      <div>
        <label className="label" htmlFor={`${id}-ambiente`}>Nome do primeiro ambiente (opcional)</label>
        <input
          id={`${id}-ambiente`}
          name="spaceName"
          maxLength={80}
          placeholder="Ex.: Casa"
          className="input"
        />
      </div>
      {state.error ? <p role="alert" className="text-sm text-debt">{state.error}</p> : null}
      <BotaoDeEnvio aEnviar="A convidar…">Convidar</BotaoDeEnvio>
    </form>
  );
}
