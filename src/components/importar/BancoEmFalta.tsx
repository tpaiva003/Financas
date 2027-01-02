"use client";

import { useFormState, useFormStatus } from "react-dom";
import { reportMissingBankAction } from "@/app/(app)/actions/importacao";
import type { ActionState } from "@/app/(app)/actions/_tipos";
import type { ImportUnknownSample } from "@/lib/import/types";

const vazio: ActionState = {};

/**
 * Reportar um banco em falta. Só vai o que está escrito no formulário, as
 * colunas que o utilizador vê e pode apagar. Nunca seguem valores nem saldos.
 */
export function BancoEmFalta({ sample }: { sample: ImportUnknownSample | null }) {
  const [state, action] = useFormState(reportMissingBankAction, vazio);
  const header = sample?.rows[0]?.filter((c) => c.trim().length > 0).join(" | ") ?? "";

  if (state.ok) {
    return (
      <p role="status" className="text-sm text-fg">
        {state.message ?? "Pedido enviado."}
      </p>
    );
  }

  return (
    <form action={action} className="space-y-4">
      <p className="text-sm text-fg-muted">
        Enviamos só o que está aqui escrito: o nome do banco e os nomes das
        colunas. Nunca seguem montantes, saldos nem movimentos.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="rep-bank">Banco</label>
          <input id="rep-bank" name="bank" required placeholder="ex.: Millennium bcp" className="input" />
        </div>
        <div>
          <label className="label" htmlFor="rep-type">Tipo de ficheiro</label>
          <input
            id="rep-type"
            name="fileType"
            placeholder="ex.: Excel, CSV, PDF"
            defaultValue={sample ? (sample.fileName.split(".").pop() ?? "") : ""}
            className="input"
          />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="rep-structure">Colunas do ficheiro (podes editar)</label>
        <textarea
          id="rep-structure"
          name="structure"
          rows={2}
          defaultValue={header}
          placeholder="ex.: Data | Descrição | Débito | Crédito | Saldo"
          className="input resize-y"
        />
      </div>
      <div>
        <label className="label" htmlFor="rep-note">Nota (opcional)</label>
        <textarea id="rep-note" name="note" rows={2} className="input resize-y" />
      </div>
      {state.error ? (
        <p role="alert" className="text-sm text-debt">{state.error}</p>
      ) : null}
      <Enviar />
    </form>
  );
}

function Enviar() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary">
      {pending ? "A enviar…" : "Enviar pedido"}
    </button>
  );
}
