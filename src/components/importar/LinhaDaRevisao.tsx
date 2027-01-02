"use client";

import { useId } from "react";
import { formatCents, palavrasDoMontante } from "@/lib/domain";
import type { ImportPreviewRow, ImportSpaceInfo } from "@/lib/import/types";
import { quantos } from "@/lib/texto";
import { MenuDeLinha } from "../ui/MenuDeLinha";
import { dataPt } from "./revisao";

export interface RowState {
  include: boolean;
  categoryId: string;
  kind: "shared" | "personal";
  /** Ambiente para onde esta linha vai. */
  spaceId: string;
}

/**
 * Uma linha do extrato por rever.
 *
 * No telemóvel são duas alturas: o nome inteiro e o valor em cima, as escolhas
 * por baixo, a toda a largura. Nos mais estreitos a categoria fica com uma
 * linha dela, para se ler o nome inteiro. Uma linha que não entra não tem escolhas a
 * fazer, e por isso não as mostra.
 */
export function LinhaDaRevisao({
  row,
  state,
  spaces,
  destino,
  noHabitual,
  isDuplicate,
  inCoveredPeriod,
  onChange,
  onCategoryChange,
  onSpaceChange,
  parecidas,
}: {
  row: ImportPreviewRow;
  state: RowState;
  spaces: ImportSpaceInfo[];
  /** O ambiente para onde vai agora. */
  destino: ImportSpaceInfo;
  /** Vai para o ambiente escolhido no primeiro passo. */
  noHabitual: boolean;
  isDuplicate: boolean;
  inCoveredPeriod: boolean;
  onChange: (patch: Partial<RowState>) => void;
  onCategoryChange: (categoryId: string) => void;
  onSpaceChange: (spaceId: string) => void;
  /** Outras do mesmo comerciante a que se pode dar a mesma categoria. */
  parecidas: {
    count: number;
    categoryName: string;
    onApply: () => void;
    onDismiss: () => void;
  } | null;
}) {
  const id = useId();
  const entrada = row.amountCents < 0;
  const outros = spaces.filter((s) => s.id !== state.spaceId);

  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-2 gap-y-2 px-3 py-2.5 sm:px-4 xl:grid-cols-[auto_minmax(0,1fr)_auto_7rem] xl:items-center xl:gap-x-4">
      <label className="-ml-2 grid h-10 w-10 cursor-pointer place-items-center">
        <input
          id={id}
          type="checkbox"
          checked={state.include}
          onChange={(e) => onChange({ include: e.target.checked })}
          className="h-5 w-5 accent-marca"
          aria-label={`Importar ${row.description}`}
        />
      </label>

      <label htmlFor={id} className="min-w-0 cursor-pointer py-1">
        <span className={`block break-words text-[0.9375rem] font-medium leading-snug ${state.include ? "text-fg" : "text-fg-muted"}`}>
          {row.description}
        </span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8125rem] text-fg-muted">
          {dataPt(row.transactionDate)}
          {entrada ? (
            <span className="chip border-credit/30 text-credit">
              {palavrasDoMontante(row.amountCents).substantivo}
            </span>
          ) : null}
          {isDuplicate ? <span className="chip">Já existe</span> : null}
          {row.repeatedInFile && !isDuplicate ? <span className="chip">Repetida nos ficheiros</span> : null}
          {inCoveredPeriod && !isDuplicate ? <span className="chip">Período já registado</span> : null}
          {noHabitual ? null : <span className="chip border-marca/40 text-marca-tinta">Vai para {destino.name}</span>}
        </span>
        {row.reconcileHint ? (
          <span className="mt-1 block text-[0.8125rem] text-warn">
            Pode ser a mesma que “{row.reconcileHint.description}”, de {dataPt(row.reconcileHint.date)}.
          </span>
        ) : null}
      </label>

      <div
        className={`py-1 text-right font-mono text-[0.9375rem] leading-snug tnum xl:col-start-4 xl:row-start-1 ${
          !state.include ? "text-fg-muted" : entrada ? "text-credit" : "text-fg"
        }`}
      >
        <span className="dinheiro">{formatCents(row.amountCents)}</span>
      </div>

      {state.include ? (
        <div className="col-span-3 flex min-w-0 items-center gap-2 max-[389px]:flex-wrap xl:col-span-1 xl:col-start-3 xl:row-start-1">
          <select
            value={state.categoryId}
            onChange={(e) => onCategoryChange(e.target.value)}
            className={`select min-h-[2.75rem] min-w-0 flex-1 truncate pl-2.5 max-[389px]:basis-full pr-7 xl:min-h-[2.5rem] xl:w-52 xl:flex-none ${
              state.categoryId ? "" : "text-fg-muted"
            }`}
            aria-label={`Categoria de ${row.description}`}
          >
            <option value="">Sem categoria</option>
            {destino.categories.map((c) => (
              <option key={c.id} value={c.id}>{c.icon ? `${c.icon} ` : ""}{c.name}</option>
            ))}
          </select>
          <select
            value={state.kind}
            onChange={(e) => onChange({ kind: e.target.value === "personal" ? "personal" : "shared" })}
            className="select min-h-[2.75rem] w-[min(7.25rem,40%)] shrink-0 pl-2.5 max-[389px]:w-auto max-[389px]:flex-1 pr-7 xl:min-h-[2.5rem] xl:w-32"
            aria-label={`Divisão de ${row.description}`}
          >
            <option value="shared">Partilhada</option>
            <option value="personal">Só minha</option>
          </select>
          {/* O mesmo extrato pode alimentar vários ambientes. */}
          {outros.length > 0 ? (
            <MenuDeLinha rotulo={`Mudar o ambiente de ${row.description}`}>
              <p className="menu-head">Enviar para</p>
              {outros.map((s) => (
                <button key={s.id} type="button" className="menu-item" onClick={() => onSpaceChange(s.id)}>
                  {s.name}
                </button>
              ))}
            </MenuDeLinha>
          ) : null}
        </div>
      ) : null}

      {parecidas ? (
        <div role="status" className="col-span-full flex flex-wrap items-center gap-x-3 gap-y-1 rounded-inner bg-marca/10 px-3 py-2 text-[0.8125rem] text-fg">
          <span className="min-w-0 flex-1 basis-40">
            Há mais {quantos(parecidas.count, "linha")} do mesmo sítio.
          </span>
          <button type="button" onClick={parecidas.onApply} className="min-h-[2.5rem] font-medium text-marca-tinta">
            Pôr também em {parecidas.categoryName}
          </button>
          <button type="button" onClick={parecidas.onDismiss} className="min-h-[2.5rem] text-fg-muted hover:text-fg">
            Agora não
          </button>
        </div>
      ) : null}
    </li>
  );
}
