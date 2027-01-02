"use client";

import { CampoPalavraChave } from "@/components/CampoPalavraChave";
import { Recado } from "@/components/PaginaSimples";
import { useFormState, useFormStatus } from "react-dom";
import { completePasswordResetAction, type ResetState } from "@/app/recuperar/actions";

const empty: ResetState = {};

export function NewPasswordForm({ token }: { token: string }) {
  const [state, action] = useFormState(completePasswordResetAction, empty);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <CampoPalavraChave
        id="np-pass"
        name="password"
        label="Palavra-chave nova"
        ajuda="Pelo menos 6 caracteres."
        autoComplete="new-password"
      />
      <CampoPalavraChave
        id="np-confirm"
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
      {pending ? "A guardar…" : "Guardar palavra-chave"}
    </button>
  );
}
