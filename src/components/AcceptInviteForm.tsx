"use client";

import { CampoPalavraChave } from "@/components/CampoPalavraChave";
import { Recado } from "@/components/PaginaSimples";
import { useFormState, useFormStatus } from "react-dom";
import { acceptMemberInviteAction, type ConviteState } from "@/app/convite/actions";

const empty: ConviteState = {};

export function AcceptInviteForm({ token }: { token: string }) {
  const [state, action] = useFormState(acceptMemberInviteAction, empty);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <CampoPalavraChave
        id="ci-pass"
        name="password"
        label="Escolhe a tua palavra-chave"
        ajuda="Pelo menos 6 caracteres."
        autoComplete="new-password"
      />
      <CampoPalavraChave
        id="ci-confirm"
        name="confirm"
        label="Outra vez, para confirmar"
        autoComplete="new-password"
      />
      {state.error ? <Recado tipo="erro">{state.error}</Recado> : null}
      <Button />
    </form>
  );
}

function Button() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary w-full">
      {pending ? "A criar a conta…" : "Aceitar e criar a conta"}
    </button>
  );
}
