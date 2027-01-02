"use client";

import { Recado } from "@/components/PaginaSimples";
import { useFormState, useFormStatus } from "react-dom";
import { requestPasswordResetAction, type ResetState } from "@/app/recuperar/actions";

const empty: ResetState = {};

export function RequestResetForm() {
  const [state, action] = useFormState(requestPasswordResetAction, empty);

  if (state.ok) {
    return (
      <div className="space-y-3">
        <Recado>{state.message}</Recado>
        <p className="text-sm leading-relaxed text-fg-muted">
          Se não chegar dentro de minutos, vê na pasta de spam. Se recebeste um
          convite e ainda não o aceitaste, o que precisas é do email de convite, não deste.
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4">
      <div>
        <label className="label" htmlFor="rec-email">Email</label>
        <input
          id="rec-email"
          name="email"
          type="email"
          required
          autoComplete="username"
          placeholder="tu@exemplo.pt"
          className="input"
        />
      </div>
      <Button />
    </form>
  );
}

function Button() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary w-full">
      {pending ? "A enviar…" : "Enviar ligação"}
    </button>
  );
}
