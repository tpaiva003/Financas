"use client";

import { Recado } from "@/components/PaginaSimples";
import { useFormState, useFormStatus } from "react-dom";
import { submitContactAction, type ContactState } from "@/app/landing-actions";

const initial: ContactState = {};

export function ContactForm() {
  const [state, action] = useFormState(submitContactAction, initial);

  if (state.ok) {
    return (
      <Recado>Mensagem recebida. Respondemos para o teu email assim que pudermos.</Recado>
    );
  }

  return (
    <form action={action} className="space-y-4">
            {/* honeypot (escondido) */}
      <input
        type="text"
        name="company"
        tabIndex={-1}
        autoComplete="off"
        className="hidden"
        aria-hidden
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="c-name">Nome (opcional)</label>
          <input id="c-name" name="name" type="text" autoComplete="name" className="input" placeholder="O teu nome" />
        </div>
        <div>
          <label className="label" htmlFor="c-email">Email</label>
          <input id="c-email" name="email" type="email" required autoComplete="email" className="input" placeholder="tu@exemplo.pt" />
        </div>
      </div>

      <div>
        <label className="label" htmlFor="c-message">Mensagem</label>
        <textarea
          id="c-message"
          name="message"
          required
          rows={4}
          className="input resize-none"
          placeholder="O que gostavas de saber ou de gerir melhor?"
        />
      </div>

      <label className="flex items-start gap-3 text-sm text-fg-muted">
        <input type="checkbox" name="consent" required className="mt-1 h-4 w-4 shrink-0" />
        <span>
          Aceito que guardem o meu contacto para me responderem. Não recebo spam e
          posso pedir para apagar quando quiser.
        </span>
      </label>

      {state.error ? <Recado tipo="erro">{state.error}</Recado> : null}

      <SubmitButton />
    </form>
  );
}

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-secondary w-full sm:w-auto">
      {pending ? "A enviar…" : "Enviar mensagem"}
    </button>
  );
}
