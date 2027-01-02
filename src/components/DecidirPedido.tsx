"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { approveExpenseAction, rejectExpenseAction } from "@/app/(app)/actions/despesas";
import { Modal } from "@/components/Modal";
import { Icone } from "@/components/ui/Icones";

/**
 * Aprovar ou rejeitar uma despesa submetida.
 *
 * Rejeitar pergunta primeiro: uma rejeitada já não volta à lista das que
 * esperam, e os dois botões estão lado a lado.
 */
export function DecidirPedido({ id, descricao, quem }: { id: string; descricao: string; quem: string }) {
  const [aRejeitar, setARejeitar] = useState(false);
  return (
    <div className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
      <button
        type="button"
        aria-label={`Rejeitar ${descricao}`}
        onClick={() => setARejeitar(true)}
        className="btn-secondary min-h-[2.75rem] sm:px-6"
      >
        Rejeitar
      </button>
      <form action={approveExpenseAction}>
        <input type="hidden" name="id" value={id} />
        <Enviar
          rotulo={`Aprovar ${descricao}`}
          className="btn min-h-[2.75rem] w-full bg-marca/15 font-semibold text-marca-tinta hover:bg-marca/25 sm:px-6"
          aEnviar="A aprovar…"
        >
          <Icone nome="certo" tamanho={18} />
          Aprovar
        </Enviar>
      </form>

      {aRejeitar ? (
        <Modal titulo="Rejeitar esta despesa?" aoFechar={() => setARejeitar(false)}>
          <p className="mt-2 text-sm leading-relaxed text-fg-muted">
            <span className="text-fg">{descricao}</span>, enviada por {quem}, não entra no saldo.
            Fica na lista de despesas marcada como rejeitada e deixa de poder ser aprovada.
          </p>
          <form action={rejectExpenseAction} className="mt-5 flex flex-wrap justify-end gap-2">
            <input type="hidden" name="id" value={id} />
            <button type="button" className="btn-secondary" onClick={() => setARejeitar(false)}>
              Cancelar
            </button>
            <Enviar
              className="btn border border-debt/40 text-debt hover:bg-debt/10"
              aEnviar="A rejeitar…"
            >
              Rejeitar
            </Enviar>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}

function Enviar({
  rotulo,
  className,
  aEnviar,
  children,
}: {
  rotulo?: string;
  className: string;
  aEnviar: string;
  children: React.ReactNode;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-label={pending ? undefined : rotulo} className={className}>
      {pending ? aEnviar : children}
    </button>
  );
}
