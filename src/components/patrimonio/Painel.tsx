"use client";

import { Modal } from "../Modal";

/** A folha lateral do património: o detalhe de um bem ou um formulário. */
export function Painel({
  titulo,
  aoFechar,
  children,
}: {
  titulo: string;
  aoFechar: () => void;
  children: React.ReactNode;
}) {
  return (
    <Modal lateral titulo={titulo} aoFechar={aoFechar}>
      <div className="text-left">{children}</div>
    </Modal>
  );
}
