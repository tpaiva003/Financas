"use client";

import { useState } from "react";
import { AddMemberForm } from "./AddMemberForm";
import { Modal } from "./Modal";
import { Icone } from "./ui/Icones";

/** A ação principal do ambiente: trazer mais alguém. */
export function ConvidarPessoa() {
  const [aberta, setAberta] = useState(false);
  return (
    <>
      <button type="button" className="btn-primary gap-2" onClick={() => setAberta(true)}>
        <Icone nome="mais" tamanho={18} />
        Convidar pessoa
      </button>
      {aberta ? (
        <Modal lateral titulo="Convidar pessoa" aoFechar={() => setAberta(false)}>
          <AddMemberForm aoAcabar={() => setAberta(false)} />
        </Modal>
      ) : null}
    </>
  );
}
