"use client";

/**
 * Os campos de uma recorrente, iguais ao criar e ao editar.
 *
 * Eram duas cópias do mesmo formulário, e cada mudança tinha de ser feita duas
 * vezes. Os nomes dos campos são os que as ações esperam.
 */

import { useState } from "react";
import { formatCents } from "@/lib/domain";
import { parseMoneyToCents } from "@/lib/money-input";

export interface OpcaoRecorrente {
  id: string;
  name: string;
  icon?: string;
}

export interface RecurringEditInitial {
  description: string;
  amount: string; // "12,34" ou ""
  valueType: "fixed" | "variable";
  frequency: "weekly" | "monthly" | "yearly";
  nextDate: string;
  endDate: string; // "" se não tiver
  categoryId: string;
  payerId: string;
  splitType: "EQUAL" | "PERCENT" | "SOLE";
  percentA: number;
  soleId: string;
}

export function CamposDaRecorrente({
  uid,
  categories,
  members,
  initial,
}: {
  /** Para os ids dos campos não se repetirem na página. */
  uid: string;
  categories: OpcaoRecorrente[];
  members: OpcaoRecorrente[];
  initial: RecurringEditInitial;
}) {
  const isPair = members.length === 2;
  const a = members[0];
  const b = members[1];

  const [valueType, setValueType] = useState(initial.valueType);
  // A percentagem só existe a dois: o servidor grava partes iguais quando há
  // mais pessoas, e o formulário tem de mostrar o que vai acontecer.
  const perdePercentagem = initial.splitType === "PERCENT" && !isPair;
  const [splitType, setSplitType] = useState(perdePercentagem ? "EQUAL" : initial.splitType);
  const [percentA, setPercentA] = useState(initial.percentA);
  const [soleId, setSoleId] = useState(initial.soleId || a?.id || "");
  const [amountStr, setAmountStr] = useState(initial.amount);

  const amountCents = parseMoneyToCents(amountStr);
  const shareA = Math.round((amountCents * percentA) / 100);
  const shareB = amountCents - shareA;

  return (
    <>
      <div>
        <label className="label" htmlFor={`r-desc-${uid}`}>O que é</label>
        <input
          id={`r-desc-${uid}`}
          name="description"
          required
          maxLength={200}
          defaultValue={initial.description}
          placeholder="ex.: Renda, luz, internet"
          className="input"
        />
      </div>

      <fieldset>
        <legend className="label">O valor é sempre o mesmo?</legend>
        <div className="grid grid-cols-2 gap-2">
          <Escolha name="valueType" value="fixed" checked={valueType === "fixed"} onChange={() => setValueType("fixed")}>
            Sim, é fixo
          </Escolha>
          <Escolha name="valueType" value="variable" checked={valueType === "variable"} onChange={() => setValueType("variable")}>
            Não, varia
          </Escolha>
        </div>
        <p className="mt-2 text-[0.8125rem] text-fg-muted">
          {valueType === "fixed"
            ? "A despesa entra sozinha no saldo, na data."
            : "Na data pedimos-te o valor real, e só então entra no saldo."}
        </p>
      </fieldset>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="label" htmlFor={`r-amount-${uid}`}>
            {valueType === "fixed" ? "Valor" : "Estimativa (opcional)"}
          </label>
          <input
            id={`r-amount-${uid}`}
            name="amount"
            inputMode="decimal"
            value={amountStr}
            onChange={(e) => setAmountStr(e.target.value)}
            placeholder="0,00"
            className="input tnum"
          />
        </div>
        <div>
          <label className="label" htmlFor={`r-freq-${uid}`}>Repete-se</label>
          <select id={`r-freq-${uid}`} name="frequency" defaultValue={initial.frequency} className="select">
            <option value="weekly">Todas as semanas</option>
            <option value="monthly">Todos os meses</option>
            <option value="yearly">Todos os anos</option>
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor={`r-next-${uid}`}>Próxima data</label>
          <input id={`r-next-${uid}`} name="nextDate" type="date" defaultValue={initial.nextDate} required className="input" />
        </div>
        <div>
          <label className="label" htmlFor={`r-end-${uid}`}>Termina em (opcional)</label>
          <input id={`r-end-${uid}`} name="endDate" type="date" defaultValue={initial.endDate} className="input" />
        </div>
      </div>

      <div>
        <label className="label" htmlFor={`r-cat-${uid}`}>Categoria</label>
        <select id={`r-cat-${uid}`} name="categoryId" defaultValue={initial.categoryId} className="select">
          <option value="">Sem categoria</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.icon ? `${c.icon} ` : ""}{c.name}</option>
          ))}
        </select>
      </div>

      <fieldset>
        <legend className="label">Quem paga</legend>
        <div className="grid grid-cols-2 gap-2">
          {members.map((m) => (
            <Escolha key={m.id} name="payerId" value={m.id} defaultChecked={m.id === initial.payerId}>
              {m.name}
            </Escolha>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="label">Como se divide</legend>
        <div className="grid grid-cols-2 gap-2">
          <Escolha name={`divisao-${uid}`} checked={splitType === "EQUAL"} onChange={() => setSplitType("EQUAL")}>
            {isPair ? "A meias" : "Partes iguais"}
          </Escolha>
          {isPair ? (
            <Escolha name={`divisao-${uid}`} checked={splitType === "PERCENT"} onChange={() => setSplitType("PERCENT")}>
              Por percentagem
            </Escolha>
          ) : null}
          {members.map((m) => (
            <Escolha
              key={m.id}
              name={`divisao-${uid}`}
              checked={splitType === "SOLE" && soleId === m.id}
              onChange={() => {
                setSplitType("SOLE");
                setSoleId(m.id);
              }}
            >
              Só de {m.name}
            </Escolha>
          ))}
        </div>
        <input type="hidden" name="splitType" value={splitType} />
        {splitType === "SOLE" ? (
          <>
            <input type="hidden" name="soleMemberId" value={soleId} />
            <p className="mt-2 text-[0.8125rem] text-fg-muted">
              Fica toda por conta de {members.find((m) => m.id === soleId)?.name}, mesmo que seja
              outra pessoa a pagar.
            </p>
          </>
        ) : null}
        {perdePercentagem ? (
          <p className="mt-2 text-[0.8125rem] text-fg">
            Estava dividida por percentagem, que só funciona entre duas pessoas. Ao guardar, fica
            como está escolhido aqui.
          </p>
        ) : null}

        {splitType === "PERCENT" && a && b ? (
          <div className="mt-3">
            <div className="flex flex-wrap items-center justify-between gap-x-3 text-[0.8125rem] text-fg-muted">
              <Parte nome={a.name} pct={percentA} cents={amountCents ? shareA : null} />
              <Parte nome={b.name} pct={100 - percentA} cents={amountCents ? shareB : null} />
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={percentA}
              onChange={(e) => setPercentA(Number(e.target.value))}
              className="mt-1 h-10 w-full accent-marca"
              aria-label={`Percentagem de ${a.name}`}
            />
            <input type="hidden" name="percentA" value={percentA} />
          </div>
        ) : null}
      </fieldset>
    </>
  );
}

function Parte({ nome, pct, cents }: { nome: string; pct: number; cents: number | null }) {
  return (
    <span>
      {nome}: <span className="font-mono tnum text-fg">{pct}%</span>
      {cents !== null ? (
        <>
          {" · "}
          <span className="dinheiro font-mono tnum text-fg">{formatCents(cents)}</span>
        </>
      ) : null}
    </span>
  );
}

/** Uma opção de uma pergunta: um botão de rádio com a caixa toda a servir de alvo. */
function Escolha({
  children,
  ...radio
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "className">) {
  return (
    <label className="flex min-h-[2.75rem] cursor-pointer items-center justify-center rounded-inner border border-hair px-3 py-2 text-center text-sm text-fg-muted transition-colors hover:text-fg has-[:checked]:border-marca has-[:checked]:bg-marca/15 has-[:checked]:font-medium has-[:checked]:text-marca-tinta has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-fg/60">
      <input type="radio" className="sr-only" {...radio} />
      <span className="min-w-0">{children}</span>
    </label>
  );
}
