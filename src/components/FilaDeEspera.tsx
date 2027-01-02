"use client";

/**
 * O formulário da fila de espera: email, consentimento, e mais nada.
 *
 * Aparece na porta fechada do registo (`/login?cheio=1`) e onde a landing o
 * quiser usar — a action é a mesma (`waitlistAction`) e o `source` diz de onde
 * veio, para se perceber o que traz pessoas.
 *
 * A resposta de sucesso é a mesma quer o email seja novo quer já esteja na
 * fila: o formulário não pode servir de oráculo de quem está inscrito.
 */

import { Recado } from "@/components/PaginaSimples";
import { useFormState, useFormStatus } from "react-dom";
import { waitlistAction, type WaitlistState } from "@/app/landing-actions";

function Botao() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="btn-primary w-full sm:w-auto"
    >
      {pending ? "A guardar…" : "Pedir acesso"}
    </button>
  );
}

export function FilaDeEspera({ source }: { source: string }) {
  const [state, act] = useFormState<WaitlistState, FormData>(waitlistAction, {});

  if (state.ok) {
    return (
      <Recado>
        Ficou guardado. Quando abrir vaga, recebes um convite nesse email, e até
        lá não te escrevemos para mais nada.
      </Recado>
    );
  }

  return (
    <form action={act} className="space-y-3">
      {/* Honeypot: escondido de pessoas, irresistível para robôs. */}
      <input
        type="text"
        name="company"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="hidden"
      />
      <input type="hidden" name="source" value={source} />

      <div>
        <label className="label" htmlFor="fila-email">O teu email</label>
        <input
          id="fila-email"
          type="email"
          name="email"
          required
          autoComplete="email"
          placeholder="tu@exemplo.pt"
          className="input"
        />
      </div>

      <label className="flex items-start gap-3 py-1 text-sm leading-relaxed text-fg-muted">
        <input type="checkbox" name="consent" required className="mt-1 h-4 w-4 shrink-0" />
        <span>Aceito que me escrevam quando houver vaga, e só para isso.</span>
      </label>

      {state.error ? <Recado tipo="erro">{state.error}</Recado> : null}

      <Botao />
    </form>
  );
}
