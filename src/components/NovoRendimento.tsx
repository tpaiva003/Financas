"use client";

import { useState } from "react";
import { useAvisos } from "./AvisoGravado";
import { IncomeForm } from "./IncomeForm";
import { Modal } from "./Modal";

/** O botão do topo e a folha onde se regista. */
export function NovoRendimento({ hoje }: { hoje: string }) {
  const [aberta, setAberta] = useState(false);
  const { avisar } = useAvisos();
  return (
    <>
      <button type="button" className="btn-primary" onClick={() => setAberta(true)}>
        Novo rendimento
      </button>
      {aberta ? (
        <Modal lateral titulo="Novo rendimento" aoFechar={() => setAberta(false)}>
          <IncomeForm
            hoje={hoje}
            aoGravar={(mensagem) => {
              setAberta(false);
              avisar("topo", mensagem);
            }}
          />
        </Modal>
      ) : null}
    </>
  );
}
