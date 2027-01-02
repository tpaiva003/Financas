"use client";

import { useState } from "react";
import { AddRecurringForm, type ExemploDeRecorrente } from "./AddRecurringForm";
import { useAvisos } from "./AvisoGravado";
import type { OpcaoRecorrente } from "./CamposDaRecorrente";
import { Modal } from "./Modal";

/** O botão que abre a folha de criar, vazia ou a partir de um exemplo. */
export function NovaRecorrente({
  botao = "Nova recorrente",
  classe = "btn-primary",
  ...form
}: {
  botao?: string;
  classe?: string;
  categories: OpcaoRecorrente[];
  members: OpcaoRecorrente[];
  currentMemberId: string;
  today: string;
  exemplo?: ExemploDeRecorrente;
}) {
  const [aberta, setAberta] = useState(false);
  const { avisar } = useAvisos();
  return (
    <>
      <button type="button" className={classe} onClick={() => setAberta(true)}>
        {botao}
      </button>
      {aberta ? (
        <Modal lateral titulo="Nova recorrente" aoFechar={() => setAberta(false)}>
          <AddRecurringForm
            {...form}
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
