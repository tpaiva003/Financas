"use client";

import { useState } from "react";
import { DEFAULT_COAST_YEARS, buildFire, formatCents, toCents } from "@/lib/domain";
import { anosPorExtenso, pct } from "./patrimonio/formato";
import { Cabecalho } from "./ui/Cabecalho";
import { ComoSeCalcula } from "./ui/ComoSeCalcula";

/** Euros para o campo de texto, em formato europeu. */
function euros(cents: number): string {
  return (cents / 100).toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

function parse(v: string): number {
  const clean = v.replace(/\s/g, "").replace(/\./g, "").replace(",", ".");
  const n = Number(clean);
  return Number.isFinite(n) ? n : 0;
}

/** A poupança com que a conta arranca. É um exemplo, e o ecrã di-lo. */
const POUPANCA_DE_EXEMPLO = "500";

/**
 * Calculadora FIRE.
 *
 * Arranca com números reais: o património vem do que está registado e o gasto
 * anual vem da média mensal das despesas do ambiente. Tudo é editável, porque
 * o valor de um exercício destes está em mexer nos pressupostos. Por isso o
 * resultado vem primeiro e nunca sai do ecrã enquanto se mexe.
 */
export function FireCalculator({
  netWorthCents,
  suggestedAnnualExpensesCents,
}: {
  netWorthCents: number;
  suggestedAnnualExpensesCents: number;
}) {
  const [annual, setAnnual] = useState(euros(suggestedAnnualExpensesCents));
  const [savings, setSavings] = useState(POUPANCA_DE_EXEMPLO);
  const [swr, setSwr] = useState(4);
  const [ret, setRet] = useState(5);

  const annualCents = toCents(parse(annual));
  const result = buildFire({
    netWorthCents,
    annualExpensesCents: annualCents,
    monthlySavingsCents: toCents(parse(savings)),
    withdrawalRatePct: swr,
    realReturnPct: ret,
  });

  // Sem gasto não há alvo, e a conta respondia "já lá chegaste" a quem ainda
  // não escreveu nada.
  const semGasto = annualCents <= 0;
  const chegou = !semGasto && result.yearsToFire === 0;
  const nunca = result.yearsToFire === null;
  const quando = semGasto
    ? "Falta o gasto por ano"
    : chegou
      ? "Já lá chegaste"
      : nunca
        ? "Assim, nunca"
        : `Daqui a ${anosPorExtenso(result.yearsToFire!)}`;
  const progresso = Math.max(0, Math.min(100, Math.round(result.progressPct)));

  return (
    <>
      <Cabecalho
        titulo="FIRE"
        frase="Independência financeira: quando o que tens rende o suficiente para pagar o ano, trabalhar passa a ser escolha."
      />

      <div className="duas-colunas">
        <section className="card p-5 sm:p-6" aria-label="Resultado">
          <p className="eyebrow">Quando lá chegas</p>
          <p className="mt-1 font-display text-4xl font-semibold tracking-tight">{quando}</p>
          {!semGasto && nunca ? (
            <p className="mt-1 text-sm text-fg-muted">
              Com esta poupança e este retorno, o dinheiro não chega ao que precisas.
            </p>
          ) : null}
          {!semGasto && !nunca && !chegou && result.targetYear ? (
            <p className="mt-1 text-sm text-fg-muted">Por volta de {result.targetYear}.</p>
          ) : null}

          {semGasto ? (
            <p className="mt-3 text-sm text-fg-muted">
              Escreve quanto gastas por ano: é isso que diz quanto é suficiente.
            </p>
          ) : (
            <>
              <div className="mt-6 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <p className="eyebrow">Precisas de</p>
                <p className="font-display text-2xl font-semibold tracking-tight tnum">
                  <span className="dinheiro">{formatCents(result.fireNumberCents)}</span>
                </p>
              </div>
              <div
                role="progressbar"
                aria-label="Parte do caminho já feita"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progresso}
                className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-panel2"
              >
                <div className="h-full rounded-full bg-marca" style={{ width: `${progresso}%` }} />
              </div>
              <p className="mt-2 text-sm text-fg-muted">
                Tens <span className="dinheiro text-fg">{formatCents(netWorthCents)}</span>, {progresso}% do
                caminho.
                {result.remainingCents > 0 ? (
                  <>
                    {" "}
                    Faltam <span className="dinheiro text-fg">{formatCents(result.remainingCents)}</span>.
                  </>
                ) : null}
              </p>

              <dl className="mt-6 grid gap-x-8 gap-y-4 border-t border-hair pt-5 sm:grid-cols-2">
                <div>
                  <dt className="eyebrow">O que já rende</dt>
                  <dd className="mt-0.5 font-display text-xl font-semibold tracking-tight tnum">
                    <span className="dinheiro">{formatCents(result.currentMonthlyIncomeCents)}</span> por mês
                  </dd>
                  <dd className="text-[0.8125rem] text-fg-muted">
                    Paga {Math.round(result.expensesCoveredPct)}% do que gastas.
                  </dd>
                </div>
                <div>
                  <dt className="eyebrow">Para poder parar de poupar</dt>
                  <dd className="mt-0.5 font-display text-xl font-semibold tracking-tight tnum">
                    <span className="dinheiro">{formatCents(result.coastNumberCents)}</span>
                  </dd>
                  <dd className="text-[0.8125rem] text-fg-muted">
                    {result.coastReached
                      ? `Já tens: a render sozinho, chega lá em ${DEFAULT_COAST_YEARS} anos.`
                      : `Com isto hoje, chegavas lá em ${DEFAULT_COAST_YEARS} anos sem poupar mais.`}
                  </dd>
                </div>
              </dl>
            </>
          )}

          <ComoSeCalcula className="mt-4">
            <p>
              O que precisas é o gasto de um ano a dividir pela taxa de levantamento: a 4%, são 25 anos
              de despesas. O tempo conta com o que já tens, a poupança de cada mês e o retorno.
            </p>
            <p>
              O retorno já vem sem a inflação, por isso os valores estão em dinheiro de hoje. Parar de
              poupar e deixar render é o que se chama &ldquo;coast FIRE&rdquo;.
            </p>
          </ComoSeCalcula>
        </section>

        <section aria-label="Os teus números">
          <div className="card space-y-5 p-5 sm:p-6">
            <h2 className="font-display text-lg font-semibold tracking-tight">Mexe nos números</h2>
            <Euros
              id="fire-annual"
              label="Gasto por ano"
              value={annual}
              onChange={setAnnual}
              nota={
                suggestedAnnualExpensesCents <= 0 ? null : annual === euros(suggestedAnnualExpensesCents) ? (
                  "É a média das tuas despesas."
                ) : (
                  <button
                    type="button"
                    onClick={() => setAnnual(euros(suggestedAnnualExpensesCents))}
                    className="min-h-[2rem] text-left underline underline-offset-4 hover:text-fg"
                  >
                    Voltar à média das despesas,{" "}
                    <span className="dinheiro">{formatCents(suggestedAnnualExpensesCents)}</span>
                  </button>
                )
              }
            />
            <Euros
              id="fire-savings"
              label="Poupança por mês"
              value={savings}
              onChange={setSavings}
              nota={savings === POUPANCA_DE_EXEMPLO ? "É um exemplo. Escreve quanto poupas tu." : null}
            />
            <Slider
              id="fire-ret"
              label="Retorno por ano"
              value={ret}
              min={0}
              max={10}
              step={0.5}
              onChange={setRet}
              hint="Já sem a inflação."
            />
            <Slider
              id="fire-swr"
              label="Quanto levantas por ano"
              value={swr}
              min={2}
              max={6}
              step={0.5}
              onChange={setSwr}
              hint="4% do que tens é o ponto de partida habitual."
            />
          </div>

          {/*
            Numa coluna só, quem mexe nos números já não vê o resultado. Esta
            faixa cola-se por cima da barra de baixo, que existe até ao `lg`.
          */}
          <div
            aria-hidden
            className="card sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] z-10 mt-3 flex flex-wrap items-baseline justify-between gap-x-4 !bg-panel px-5 py-3 text-sm lg:bottom-4 xl:hidden"
          >
            <span className="font-medium text-fg">{quando}</span>
            {semGasto ? null : (
              <span className="text-fg-muted">
                precisas de <span className="dinheiro tnum text-fg">{formatCents(result.fireNumberCents)}</span>
              </span>
            )}
          </div>
          <p className="sr-only" role="status">
            {quando}
          </p>
        </section>
      </div>
    </>
  );
}

function Euros({
  id,
  label,
  value,
  onChange,
  nota,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  nota: React.ReactNode;
}) {
  return (
    <div>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="input pr-8"
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-fg-muted">
          €
        </span>
      </div>
      {nota ? <div className="mt-1 text-[0.8125rem] text-fg-muted">{nota}</div> : null}
    </div>
  );
}

function Slider({
  id,
  label,
  value,
  min,
  max,
  step,
  onChange,
  hint,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  hint: string;
}) {
  return (
    <div>
      <label className="label mb-0 flex justify-between gap-3" htmlFor={id}>
        {label}
        <span className="font-mono tnum text-fg">{pct(value)}</span>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={pct(value)}
        aria-describedby={`${id}-nota`}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-10 w-full accent-marca-tinta"
      />
      <p id={`${id}-nota`} className="text-[0.8125rem] text-fg-muted">
        {hint}
      </p>
    </div>
  );
}
