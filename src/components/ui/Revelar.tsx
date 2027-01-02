"use client";

import { useState } from "react";

/**
 * Um formulário que só se vê quando alguém o quer.
 *
 * As listas traziam o formulário de criar sempre aberto por baixo: ao chegar,
 * seis campos vazios pesavam mais do que o que já lá estava.
 */
export function Revelar({
  botao,
  titulo,
  children,
  principal = true,
  aberto: abertoAoChegar = false,
}: {
  botao: React.ReactNode;
  titulo: string;
  children: React.ReactNode;
  principal?: boolean;
  aberto?: boolean;
}) {
  const [aberto, setAberto] = useState(abertoAoChegar);
  if (!aberto) {
    return (
      <button
        type="button"
        onClick={() => setAberto(true)}
        className={principal ? "btn-primary" : "btn-secondary"}
      >
        {botao}
      </button>
    );
  }
  return (
    <section className="card w-full p-5 sm:p-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="font-display text-lg font-semibold tracking-tight">{titulo}</h2>
        <button type="button" onClick={() => setAberto(false)} className="btn-ghost -mr-3 px-3">
          Fechar
        </button>
      </div>
      {children}
    </section>
  );
}
