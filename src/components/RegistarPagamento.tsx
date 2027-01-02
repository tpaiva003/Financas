"use client";

/**
 * O caminho curto para acertar: o pagamento já vem decidido, só se confirma.
 *
 * Pede confirmação porque um acerto não se apaga na app, e a data porque nem
 * sempre se regista no dia em que se pagou. Quem pagou outro valor tem o
 * formulário completo ao lado.
 */

import { useId, useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { createSettlementAction } from "@/app/(app)/actions/acertos";
import type { ActionState } from "@/app/(app)/actions/_tipos";
import { Modal } from "./Modal";

const vazio: ActionState = {};

interface Pessoa {
  id: string;
  nome: string;
}

export function RegistarPagamento({
  de,
  para,
  valor,
  etiqueta,
  hoje,
  principal,
}: {
  de: Pessoa;
  para: Pessoa;
  /** Como se escreve num campo: "359,13". */
  valor: string;
  /** O mesmo valor, para se ler. */
  etiqueta: string;
  hoje: string;
  principal: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setAberto(true)}
        className={`${principal ? "btn-primary max-sm:w-full" : "btn-secondary"} shrink-0`}
        aria-label={principal ? undefined : `Registar o pagamento de ${de.nome} a ${para.nome}`}
      >
        Registar pagamento
      </button>
      {aberto ? (
        <Modal titulo="Registar pagamento" aoFechar={() => setAberto(false)}>
          <Confirmar de={de} para={para} valor={valor} etiqueta={etiqueta} hoje={hoje} aoFechar={() => setAberto(false)} />
        </Modal>
      ) : null}
    </>
  );
}

function Confirmar({
  de,
  para,
  valor,
  etiqueta,
  hoje,
  aoFechar,
}: {
  de: Pessoa;
  para: Pessoa;
  valor: string;
  etiqueta: string;
  hoje: string;
  aoFechar: () => void;
}) {
  const [state, acao] = useFormState(createSettlementAction, vazio);
  const id = useId();
  return (
    <form action={acao} className="mt-3 space-y-4">
      <p className="text-[0.9375rem] leading-relaxed text-fg-muted">
        <span className="font-medium text-fg">{de.nome}</span> pagou{" "}
        <span className="dinheiro font-medium text-fg">{etiqueta}</span> a{" "}
        <span className="font-medium text-fg">{para.nome}</span>.
      </p>
      <input type="hidden" name="fromUserId" value={de.id} />
      <input type="hidden" name="toUserId" value={para.id} />
      <input type="hidden" name="amount" value={valor} />
      <div>
        <label className="label" htmlFor={id}>Em que dia</label>
        <input id={id} name="date" type="date" defaultValue={hoje} required className="input" />
      </div>
      {state.error ? (
        <p role="alert" className="text-sm text-debt">{state.error}</p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Confirma />
        <button type="button" onClick={aoFechar} className="btn-ghost">Cancelar</button>
      </div>
    </form>
  );
}

function Confirma() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary">
      {pending ? "A registar…" : "Confirmar"}
    </button>
  );
}
