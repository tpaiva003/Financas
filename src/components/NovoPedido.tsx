"use client";

/**
 * Abrir um pedido de ajuda.
 *
 * Numa folha e não na página: quem chega à ajuda quase sempre vem ver o que
 * responderam a um pedido que já abriu, e um formulário aberto por cima da
 * lista empurrava para baixo exactamente o que a pessoa veio ler.
 */

import { useEffect, useState } from "react";
import { useFormState } from "react-dom";
import { abrirPedidoAction } from "@/app/(app)/actions/ajuda";
import type { ActionState } from "@/app/(app)/actions/_tipos";
import { TICKET_ASSUNTO_MAX, TICKET_CORPO_MAX } from "@/lib/domain";
import { BotaoDeEnvio } from "./BotaoDeEnvio";
import { Modal } from "./Modal";

const vazio: ActionState = {};

export function NovoPedido() {
  const [state, abrir] = useFormState(abrirPedidoAction, vazio);
  const [aberto, setAberto] = useState(false);

  // Enviado, fecha: a confirmação e o pedido na lista estão por baixo da folha.
  useEffect(() => {
    if (state.ok) setAberto(false);
  }, [state]);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" onClick={() => setAberto(true)} className="btn-primary">
        Novo pedido
      </button>
      {state.ok ? (
        <p role="status" className="text-sm text-fg">{state.message}</p>
      ) : null}

      {aberto ? (
        <Modal lateral titulo="Novo pedido" aoFechar={() => setAberto(false)}>
          <form action={abrir} className="space-y-4">
            <div>
              <label className="label" htmlFor="pedido-assunto">Assunto</label>
              <input
                id="pedido-assunto"
                name="assunto"
                required
                maxLength={TICKET_ASSUNTO_MAX}
                placeholder="Ex.: O saldo não bate certo"
                className="input"
              />
            </div>

            <div>
              <label className="label" htmlFor="pedido-corpo">O que se passa</label>
              <textarea
                id="pedido-corpo"
                name="corpo"
                required
                rows={7}
                maxLength={TICKET_CORPO_MAX}
                aria-describedby="pedido-corpo-nota"
                className="input min-h-[9rem] resize-y"
              />
              <p id="pedido-corpo-nota" className="mt-1.5 text-[0.8125rem] text-fg-muted">
                Ajuda dizeres o que fizeste, o que esperavas e o que aconteceu. Só tu e quem
                responde veem isto.
              </p>
            </div>

            {state.error ? <p role="alert" className="text-sm text-debt">{state.error}</p> : null}
            <BotaoDeEnvio aEnviar="A enviar…">Enviar pedido</BotaoDeEnvio>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}
