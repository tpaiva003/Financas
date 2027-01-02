"use client";

import { Modal } from "../Modal";

/**
 * A folha lateral do património: o detalhe de um bem ou um formulário.
 *
 * O que a distingue do `Modal` é não se fechar por engano. O `cancel` sobe do
 * que está lá dentro: desistir de escolher um ficheiro, ou carregar no Escape
 * numa pergunta aberta por cima, chegava aqui e fechava também a folha.
 */
export function Painel({
  titulo,
  aoFechar,
  children,
}: {
  titulo: string;
  aoFechar: () => void;
  children: React.ReactNode;
}) {
  const parar = { onCancel: (e: React.SyntheticEvent) => e.stopPropagation() };
  return (
    <Modal lateral titulo={titulo} aoFechar={aoFechar}>
      <div {...parar} className="text-left">{children}</div>
    </Modal>
  );
}
