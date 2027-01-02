"use client";

import { useState } from "react";
import { Modal } from "../Modal";

/**
 * Um botão que abre uma folha com o que lhe derem.
 *
 * Os filhos só existem enquanto ela está aberta: uma lista de quarenta linhas
 * deixa de carregar quarenta formulários escondidos. Podem ser desenhados no
 * servidor.
 *
 * `fecharAoEnviar` é para formulários cuja ação não dá resposta no ecrã. Quem
 * mostra um erro ou um "gravado" lá dentro não o usa, senão nunca se lia.
 */
export function Folha({
  botao,
  titulo,
  classeDoBotao = "btn-secondary",
  rotulo,
  fecharAoEnviar = false,
  children,
}: {
  botao: React.ReactNode;
  titulo: string;
  classeDoBotao?: string;
  /** Nome do botão para leitores de ecrã, quando o texto não chega. */
  rotulo?: string;
  fecharAoEnviar?: boolean;
  children: React.ReactNode;
}) {
  const [aberta, setAberta] = useState(false);
  return (
    <>
      <button type="button" className={classeDoBotao} aria-label={rotulo} onClick={() => setAberta(true)}>
        {botao}
      </button>
      {aberta ? (
        <Modal lateral titulo={titulo} aoFechar={() => setAberta(false)}>
          <div onSubmit={fecharAoEnviar ? () => setTimeout(() => setAberta(false), 0) : undefined}>
            {children}
          </div>
        </Modal>
      ) : null}
    </>
  );
}
