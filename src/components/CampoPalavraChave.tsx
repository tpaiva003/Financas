"use client";

import { useState } from "react";

/**
 * Campo de palavra-chave que se pode destapar.
 *
 * O botão diz o que vai fazer ("Mostrar", "Ocultar"), por isso não leva
 * `aria-pressed`: as duas coisas juntas liam-se ao contrário.
 */
export function CampoPalavraChave({
  id,
  label,
  ajuda,
  ...campo
}: {
  id: string;
  label: string;
  ajuda?: string;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "id" | "type" | "className">) {
  const [visivel, setVisivel] = useState(false);

  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <div className="relative">
        <input
          {...campo}
          id={id}
          type={visivel ? "text" : "password"}
          required
          minLength={6}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-describedby={ajuda ? `${id}-ajuda` : undefined}
          className="input pr-24"
        />
        <button
          type="button"
          onClick={() => setVisivel((v) => !v)}
          aria-controls={id}
          className="absolute inset-y-0 right-0 rounded-inner px-3.5 text-[0.8125rem] font-medium text-fg-muted hover:text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-fg/60"
        >
          {visivel ? "Ocultar" : "Mostrar"}
          <span className="sr-only"> palavra-chave</span>
        </button>
      </div>
      {ajuda ? (
        <p id={`${id}-ajuda`} className="mt-1.5 text-[0.8125rem] text-fg-faint">{ajuda}</p>
      ) : null}
    </div>
  );
}
