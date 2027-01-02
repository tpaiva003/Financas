"use client";

import { useState, useTransition } from "react";
import { apagarSplitAction } from "@/app/(app)/actions/movimentos";
import { ConfirmarAcao } from "../ConfirmarAcao";

/** Desfazer um desdobramento muda as unidades e o custo da ficha toda: pergunta-se antes. */
export function DesfazerSplit({ id, assetId, descricao }: { id: string; assetId: string; descricao: string }) {
  const [aberto, setAberto] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const [ocupado, correr] = useTransition();
  return (
    <>
      <button
        type="button"
        className="btn-ghost shrink-0 px-3"
        aria-label={`Desfazer o desdobramento ${descricao}`}
        onClick={() => setAberto(true)}
      >
        Desfazer
      </button>
      {aberto ? (
        <ConfirmarAcao
          titulo="Desfazer este desdobramento?"
          botao="Desfazer"
          perigo
          aCorrer={ocupado}
          falhou={falhou}
          aoFechar={() => setAberto(false)}
          aoConfirmar={() => {
            const fd = new FormData();
            fd.set("id", id);
            fd.set("assetId", assetId);
            setFalhou(false);
            correr(async () => {
              await apagarSplitAction(fd).catch(() => setFalhou(true));
            });
          }}
        >
          <p>
            As unidades compradas antes voltam a contar como a corretora as registou. Podes registá-lo outra
            vez quando quiseres.
          </p>
        </ConfirmarAcao>
      ) : null}
    </>
  );
}
