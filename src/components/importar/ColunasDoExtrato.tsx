"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { AmostraDoFicheiro, opcoesDeColuna } from "./Amostra";
import { Escolha } from "./Escolha";

/**
 * Mapeamento manual de colunas (REQ-IMP-7).
 *
 * Quando não reconhecemos o ficheiro, mostramos as primeiras linhas e pedimos
 * ao utilizador para apontar as colunas. É isto que dispensa qualquer análise
 * automática: quem tem o ficheiro à frente sabe ler a tabela melhor do que nós.
 * Serve também para corrigir uma coluna que saiu trocada.
 *
 * Fica dentro do formulário do ficheiro, por isso o que já foi escolhido é
 * reenviado tal como está. Só existe enquanto se vê: montado às escondidas,
 * mandava estas colunas com o ficheiro seguinte.
 */
export function ColunasDoExtrato({
  linhas,
  cabecalho,
  mapa,
}: {
  /** As primeiras linhas do ficheiro, ou só a dos nomes quando já se sabe qual é. */
  linhas: string[][];
  /** Em que linha do ficheiro estão os nomes. Em falta, pergunta-se. */
  cabecalho?: number;
  mapa?: Record<string, number | boolean> | null;
}) {
  const [linha, setLinha] = useState(
    cabecalho === undefined && typeof mapa?.headerRow === "number" ? mapa.headerRow : 0,
  );
  const de = (chave: string) => {
    const v = mapa?.[chave];
    return typeof v === "number" && v >= 0 ? String(v) : "";
  };
  const [umaColuna, setUmaColuna] = useState(!de("debitCol") && !de("creditCol"));

  const largura = linhas.reduce((m, l) => Math.max(m, l.length), 0);
  const opcoes = opcoesDeColuna(Array.from({ length: largura }, (_, i) => linhas[linha]?.[i] ?? ""));

  const coluna = (id: string, name: string, rotulo: string, obrigatoria = true) => (
    <div>
      <label className="label" htmlFor={id}>{rotulo}</label>
      <select id={id} name={name} required={obrigatoria} defaultValue={de(name)} className="select min-h-[2.75rem]">
        <option value="">{obrigatoria ? "Escolher…" : "Não vem no ficheiro"}</option>
        {opcoes}
      </select>
    </div>
  );

  return (
    <div className="space-y-5">
      <input type="hidden" name="manual" value="1" />
      {cabecalho === undefined ? (
        <AmostraDoFicheiro linhas={linhas} cabecalho={linha} aoEscolher={setLinha} />
      ) : (
        <input type="hidden" name="headerRow" value={cabecalho} />
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {coluna("map-date", "dateCol", "Data")}
        {coluna("map-desc", "descriptionCol", "Descrição")}
      </div>

      <div role="group" aria-label="Como vêm os valores" className="grid grid-cols-2 gap-2">
        <Escolha ativa={umaColuna} aoEscolher={() => setUmaColuna(true)}>Uma coluna de valor</Escolha>
        <Escolha ativa={!umaColuna} aoEscolher={() => setUmaColuna(false)}>Débito e crédito separados</Escolha>
      </div>

      {umaColuna ? (
        <div>
          <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
            {coluna("map-amount", "amountCol", "Valor")}
            <label className="flex min-h-[2.75rem] items-center gap-2.5 self-end text-sm text-fg">
              <input
                type="checkbox"
                name="invertSign"
                className="h-5 w-5 accent-marca"
                defaultChecked={mapa ? mapa.invertSign === true : true}
              />
              Os gastos vêm com sinal negativo
            </label>
          </div>
          <p className="mt-1.5 text-xs text-fg-muted">Atenção: o saldo da conta não é o valor do movimento.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {coluna("map-debit", "debitCol", "Débito (gastos)", false)}
          {coluna("map-credit", "creditCol", "Crédito (entradas)", false)}
        </div>
      )}

      <LerComEstas />
    </div>
  );
}

export function LerComEstas() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary min-h-[2.75rem] w-full sm:w-auto">
      {pending ? "A ler…" : "Ler com estas colunas"}
    </button>
  );
}
