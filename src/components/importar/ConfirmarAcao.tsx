"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { Modal } from "../Modal";

/** Um botão que desfaz alguma coisa, e que pergunta antes. */
export function ConfirmarAcao({
  botao,
  rotulo,
  titulo,
  confirmar,
  acao,
  campos,
  children,
}: {
  botao: string;
  /** Nome do botão para leitores de ecrã: "Anular" sozinho não diz o quê. */
  rotulo: string;
  titulo: string;
  confirmar: string;
  acao: (fd: FormData) => Promise<void>;
  campos: Record<string, string>;
  /** O que acontece se se confirmar. */
  children: React.ReactNode;
}) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label={rotulo}
        onClick={() => setAberto(true)}
        className="btn-ghost min-h-[2.5rem] shrink-0 px-3 text-[0.8125rem]"
      >
        {botao}
      </button>
      {aberto ? (
        <Modal titulo={titulo} aoFechar={() => setAberto(false)}>
          <div className="mt-2 text-sm leading-relaxed text-fg-muted">{children}</div>
          <form
            action={async (fd) => {
              await acao(fd);
              setAberto(false);
            }}
            className="mt-5 flex flex-wrap justify-end gap-2"
          >
            {Object.entries(campos).map(([nome, valor]) => (
              <input key={nome} type="hidden" name={nome} value={valor} />
            ))}
            <button type="button" onClick={() => setAberto(false)} className="btn-ghost">
              Cancelar
            </button>
            <Confirmar texto={confirmar} />
          </form>
        </Modal>
      ) : null}
    </>
  );
}

function Confirmar({ texto }: { texto: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-secondary border-debt/40 text-debt">
      {pending ? "Um momento…" : texto}
    </button>
  );
}
