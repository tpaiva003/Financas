"use client";

/**
 * Apagar um investimento inteiro, da ficha dele.
 *
 * **Porque é que isto existe.** Os investimentos são desenhados em cartões, e o
 * cartão não tem "Remover"; a ficha só tinha o "Remover" de cada movimento. Um
 * investimento criado por engano — sem movimentos nenhuns, que é como fica
 * quem se enganou a registar — não se conseguia apagar em lado nenhum.
 *
 * **Com uma pergunta pelo meio, e a dizer o que leva atrás.** Não tem volta, e
 * o que desaparece com ele (movimentos, desdobramentos, documentos) não está à
 * vista de quem carrega.
 */

import { useFormState, useFormStatus } from "react-dom";
import { removerInvestimentoAction } from "@/app/(app)/actions/patrimonio";
import { quantos } from "@/lib/texto";
import { Modal } from "./Modal";
import type { ActionState } from "@/app/(app)/actions/_tipos";

const vazio: ActionState = {};

function Apagar() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-secondary border-debt/40 text-debt" disabled={pending}>
      {pending ? "A apagar…" : "Apagar investimento"}
    </button>
  );
}

export function RemoverInvestimento({
  id,
  nome,
  movimentos,
  documentos,
  aoFechar,
}: {
  id: string;
  nome: string;
  /** Quantos movimentos vão atrás. */
  movimentos: number;
  /** Quantos documentos vão atrás. */
  documentos: number;
  aoFechar: () => void;
}) {
  const [state, remover] = useFormState(removerInvestimentoAction, vazio);

  const leva = [
    movimentos > 0 ? quantos(movimentos, "movimento") : null,
    documentos > 0 ? quantos(documentos, "documento") : null,
  ].filter(Boolean);

  return (
    <Modal titulo="Apagar este investimento?" aoFechar={aoFechar}>
      <p className="mt-2 text-sm leading-relaxed text-fg-muted">
        Apaga <span className="font-medium text-fg">{nome}</span> da carteira
        {leva.length > 0 ? `, e com ele ${leva.join(" e ")}` : ", que não tem movimentos registados"}.
        Não tem volta.
      </p>
      <p className="mt-2 text-sm leading-relaxed text-fg-muted">
        Se só já não tens esta posição, regista antes a venda: assim o histórico e a mais-valia
        ficam, que é o que interessa quando chegar a altura de os declarar.
      </p>

      {state.error ? (
        <p role="alert" className="mt-3 text-sm text-debt">
          {state.error}
        </p>
      ) : null}
      <form action={remover} className="mt-5 flex flex-wrap justify-end gap-2">
        <input type="hidden" name="id" value={id} />
        <button type="button" onClick={aoFechar} className="btn-ghost">
          Cancelar
        </button>
        <Apagar />
      </form>
    </Modal>
  );
}
