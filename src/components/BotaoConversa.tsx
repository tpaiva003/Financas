"use client";

import { abrirConversa } from "./conversa-evento";
import { Icone } from "./ui/Icones";

/** Abre a conversa, no cabeçalho do telemóvel. Ver `conversa-evento`. */
export function BotaoConversa() {
  return (
    <button
      type="button"
      onClick={abrirConversa}
      aria-label="Perguntar sobre as tuas contas"
      title="Perguntar sobre as tuas contas"
      className="grid h-[min(2.25rem,44px)] w-[min(2.25rem,44px)] shrink-0 place-items-center rounded-full border border-hair text-fg-muted transition-colors hover:border-fg/30 hover:text-fg"
    >
      <Icone nome="mensagens" tamanho={16} />
    </button>
  );
}
