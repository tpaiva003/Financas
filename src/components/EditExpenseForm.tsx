"use client";

import { useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { updateExpenseAction, deleteExpenseAction } from "@/app/(app)/actions/despesas";
import type { ActionState } from "@/app/(app)/actions/_tipos";
import { CampoFicheiro } from "@/components/CampoFicheiro";
import {
  CamposDaDespesa,
  FORMULARIO,
  type ValoresDaDespesa,
} from "@/components/CamposDaDespesa";
import { Modal } from "@/components/Modal";
import type { Participante } from "@/lib/despesa-formulario";
import type { Category } from "@/lib/data";
import type { Split } from "@/lib/domain";

const empty: ActionState = {};

export function EditExpenseForm({
  id,
  categories,
  members,
  initial,
  hoje,
  hasReceipt,
  divisaoGravada,
}: {
  id: string;
  categories: Category[];
  members: Participante[];
  initial: ValoresDaDespesa;
  hoje: string;
  hasReceipt: boolean;
  divisaoGravada?: Split;
}) {
  const [resposta, formAction] = useFormState(updateExpenseAction, empty);
  // Um redirecionamento para esta mesma página (o recibo falhou) chega sem estado.
  const state = resposta ?? empty;
  const [aApagar, setAApagar] = useState(false);

  const recibo = (
    <div>
      <div className="flex items-center justify-between gap-3">
        <label className="label" htmlFor="receipt">{hasReceipt ? "Trocar o recibo" : "Recibo (opcional)"}</label>
        {hasReceipt ? (
          <a
            href={`/api/receipt/${id}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-[2.5rem] items-center text-[0.8125rem] font-medium text-marca-tinta hover:underline"
          >
            Ver o recibo atual ↗
          </a>
        ) : null}
      </div>
      <CampoFicheiro
        id="receipt"
        name="receipt"
        fotografia
        accept="image/*,application/pdf"
        className="block w-full text-sm text-fg-muted file:mr-3 file:rounded-lg file:border-0 file:bg-panel2 file:px-3 file:py-2.5 file:text-sm file:text-fg hover:file:bg-panel2/70"
      />
    </div>
  );

  return (
    <>
      <form action={formAction} className={FORMULARIO}>
        <input type="hidden" name="id" value={id} />
        <CamposDaDespesa
          categories={categories}
          members={members}
          hoje={hoje}
          aEditar
          inicial={initial}
          recibo={recibo}
          guardar="Guardar alterações"
          erro={state.error}
          divisaoGravada={divisaoGravada}
        />
      </form>

      <button
        type="button"
        onClick={() => setAApagar(true)}
        className="btn-ghost mt-3 w-full text-debt hover:text-debt lg:w-auto lg:px-0"
      >
        Apagar despesa
      </button>
      {aApagar ? (
        <Modal titulo="Apagar esta despesa?" aoFechar={() => setAApagar(false)}>
          <p className="mt-2 text-sm leading-relaxed text-fg-muted">
            <span className="text-fg">{initial.description}</span> sai da lista
            {initial.kind === "shared" ? " e deixa de contar no saldo de toda a gente" : ""}. Não dá
            para desfazer aqui.
          </p>
          <form action={deleteExpenseAction} className="mt-5 flex flex-wrap justify-end gap-2">
            <input type="hidden" name="id" value={id} />
            <button type="button" className="btn-secondary" onClick={() => setAApagar(false)}>
              Cancelar
            </button>
            <BotaoDeApagar />
          </form>
        </Modal>
      ) : null}
    </>
  );
}

function BotaoDeApagar() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="btn border border-debt/40 text-debt hover:bg-debt/10"
    >
      {pending ? "A apagar…" : "Apagar"}
    </button>
  );
}
