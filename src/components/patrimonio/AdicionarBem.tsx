"use client";

import { useState } from "react";
import { AssetForm } from "../AssetForm";
import type { OwnershipMember } from "../OwnershipField";
import { Painel } from "./Painel";

/** O botão principal dos Ativos e das Dívidas. O formulário só existe aberto. */
export function AdicionarBem({
  contexto,
  members,
  bensFinanciaveis,
  podeLerContrato,
}: {
  contexto: "ativos" | "dividas";
  members: OwnershipMember[];
  bensFinanciaveis: { id: string; name: string }[];
  podeLerContrato: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  const [feito, setFeito] = useState<string | null>(null);
  const nome = contexto === "dividas" ? "Adicionar dívida" : "Adicionar ativo";
  return (
    <>
      <button
        type="button"
        className="btn-primary"
        onClick={() => {
          setFeito(null);
          setAberto(true);
        }}
      >
        {nome}
      </button>
      {feito ? (
        <p role="status" className="basis-full text-sm text-fg-muted">
          {feito}
        </p>
      ) : null}
      {aberto ? (
        <Painel titulo={nome} aoFechar={() => setAberto(false)}>
          <AssetForm
            contexto={contexto}
            members={members}
            bensFinanciaveis={bensFinanciaveis}
            podeLerContrato={podeLerContrato}
            aoGravar={(m) => {
              setFeito(m);
              setAberto(false);
            }}
          />
        </Painel>
      ) : null}
    </>
  );
}
