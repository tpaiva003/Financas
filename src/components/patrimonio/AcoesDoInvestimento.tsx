"use client";

import { useState } from "react";
import { AssetForm, type AssetFormValues } from "../AssetForm";
import { RemoverInvestimento } from "../RemoverInvestimento";
import { TradeForm } from "../TradeForm";
import { MenuDeLinha } from "../ui/MenuDeLinha";
import { Painel } from "./Painel";

/**
 * O que se pode fazer a um investimento, no topo da ficha dele.
 *
 * Registar um movimento é o que se faz todas as semanas e fica à vista. Editar
 * e apagar vão para o menu: o que destrói não se põe ao lado do que se usa.
 */
export function AcoesDoInvestimento({
  ativo,
  movimentos,
  documentos,
}: {
  ativo: AssetFormValues;
  movimentos: number;
  documentos: number;
}) {
  const [aberto, setAberto] = useState<"movimento" | "editar" | "apagar" | null>(null);
  const [feito, setFeito] = useState<string | null>(null);
  const fechar = () => setAberto(null);
  const abrir = (qual: NonNullable<typeof aberto>) => {
    setFeito(null);
    setAberto(qual);
  };
  const gravou = (m: string) => {
    setFeito(m);
    setAberto(null);
  };

  return (
    <>
      <button type="button" className="btn-primary" onClick={() => abrir("movimento")}>
        Registar movimento
      </button>
      <MenuDeLinha rotulo={`Mais ações de ${ativo.name}`}>
        <button type="button" className="menu-item" onClick={() => abrir("editar")}>
          Editar investimento
        </button>
        <button type="button" className="menu-item text-debt" onClick={() => abrir("apagar")}>
          Apagar investimento
        </button>
      </MenuDeLinha>
      {feito ? (
        <p role="status" className="basis-full text-sm text-fg-muted">
          {feito}
        </p>
      ) : null}

      {aberto === "movimento" ? (
        <Painel titulo="Registar movimento" aoFechar={fechar}>
          <TradeForm assetId={ativo.id} assetName={ativo.name} aoGravar={gravou} />
        </Painel>
      ) : null}
      {aberto === "editar" ? (
        <Painel titulo="Editar investimento" aoFechar={fechar}>
          {movimentos > 0 ? (
            <p className="mb-4 text-sm text-fg-muted">
              As unidades e o custo vêm dos movimentos. Corrige-os lá, na lista da ficha.
            </p>
          ) : null}
          <AssetForm asset={ativo} temMovimentos={movimentos > 0} aoGravar={gravou} />
        </Painel>
      ) : null}
      {aberto === "apagar" ? (
        <RemoverInvestimento
          id={ativo.id}
          nome={ativo.name}
          movimentos={movimentos}
          documentos={documentos}
          aoFechar={fechar}
        />
      ) : null}
    </>
  );
}
