"use client";

/**
 * A caixa de responder a um pedido.
 *
 * A mesma para os dois lados, com uma diferença que não é de estilo: só quem é
 * administrador vê a escolha de **nota interna** e o seletor de estado. E o que
 * decide não é este componente, é o servidor, que recusa uma nota interna a
 * quem não é administrador. Aqui só se decide o que se desenha; um `admin`
 * forjado no cliente não passaria disso.
 *
 * **A nota interna é visualmente diferente enquanto se escreve.** Escrever uma
 * coisa que não pode ser lida por quem perguntou, numa caixa igual à das
 * respostas, é um acidente à espera de acontecer. Com ela escolhida, a caixa
 * muda de cor e diz por palavras quem vai ler.
 */

import { useEffect, useRef, useState } from "react";
import { useFormState } from "react-dom";
import { responderPedidoAction } from "@/app/(app)/actions/ajuda";
import type { ActionState } from "@/app/(app)/actions/_tipos";
import { TICKET_CORPO_MAX, TICKET_STATUSES } from "@/lib/domain";
import { ESTADO_PARA_A_EQUIPA } from "@/lib/pedidos-por-responder";
import { BotaoDeEnvio } from "./BotaoDeEnvio";

const vazio: ActionState = {};

export function PedidoResposta({
  ticketId,
  admin = false,
}: {
  ticketId: string;
  admin?: boolean;
}) {
  const [state, responder] = useFormState(responderPedidoAction, vazio);
  const [interna, setInterna] = useState(false);
  const formulario = useRef<HTMLFormElement>(null);

  // Enviada, a caixa esvazia-se: com o texto ainda lá, o gesto seguinte era
  // enviá-lo outra vez.
  useEffect(() => {
    if (!state.ok) return;
    formulario.current?.reset();
    setInterna(false);
  }, [state]);

  return (
    <form ref={formulario} action={responder} className="card flex flex-col gap-4 p-4 sm:p-5">
      <input type="hidden" hidden name="ticketId" value={ticketId} />
      {admin ? <input type="hidden" hidden name="interna" value={interna ? "1" : "0"} /> : null}

      {admin ? (
        <div role="group" aria-label="O que vais escrever" className="flex flex-wrap gap-1">
          <button
            type="button"
            onClick={() => setInterna(false)}
            aria-pressed={!interna}
            className={`pastilha min-h-[2.5rem] ${interna ? "" : "pastilha-ativa"}`}
          >
            Resposta
          </button>
          <button
            type="button"
            onClick={() => setInterna(true)}
            aria-pressed={interna}
            className={`pastilha min-h-[2.5rem] ${interna ? "bg-warn/15 text-warn hover:bg-warn/15 hover:text-warn" : ""}`}
          >
            Nota interna
          </button>
        </div>
      ) : null}

      <div>
        <label className="label" htmlFor={`resposta-${ticketId}`}>
          {interna ? "Nota interna" : "A tua resposta"}
        </label>
        <textarea
          id={`resposta-${ticketId}`}
          name="corpo"
          rows={4}
          required={!admin}
          maxLength={TICKET_CORPO_MAX}
          className={`input min-h-[7rem] resize-y ${interna ? "border-warn/50 bg-warn/5" : ""}`}
        />
        {interna ? (
          <p className="mt-1.5 text-[0.8125rem] text-fg-muted">
            Quem abriu o pedido <strong className="font-medium text-fg">não</strong> vê isto.
          </p>
        ) : null}
      </div>

      {admin ? (
        <div>
          <label className="label" htmlFor={`estado-${ticketId}`}>Estado depois de enviar</label>
          {/*
            A primeira opção vai vazia, e é o servidor que decide: uma resposta
            põe o pedido à espera da pessoa, uma nota interna não lhe mexe. Com
            o estado atual pré-escolhido, um pedido respondido continuava "Por
            ler" para quem o abriu.
          */}
          <select
            id={`estado-${ticketId}`}
            name="estado"
            defaultValue=""
            className="select sm:max-w-xs"
          >
            <option value="">{interna ? "Fica como está" : "À espera da pessoa (automático)"}</option>
            {TICKET_STATUSES.map((s) => (
              <option key={s} value={s}>
                {ESTADO_PARA_A_EQUIPA[s]}
              </option>
            ))}
          </select>
          <p className="mt-1.5 text-[0.8125rem] text-fg-muted">
            Para mudar só o estado, escolhe-o e deixa a caixa vazia.
          </p>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <BotaoDeEnvio aEnviar="A enviar…">{interna ? "Guardar nota interna" : "Enviar"}</BotaoDeEnvio>
        {state.error ? <span role="alert" className="text-sm text-debt">{state.error}</span> : null}
        {state.ok ? <span role="status" className="text-sm text-fg">{state.message}</span> : null}
      </div>
    </form>
  );
}
