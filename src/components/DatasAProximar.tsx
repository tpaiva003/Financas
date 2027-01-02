"use client";

/**
 * As datas que se aproximam, na carteira.
 *
 * **Só aparece quando há alguma.** Um painel permanente com "próximos
 * resultados" de tudo o que se tem seria lido durante uma semana e ignorado
 * para sempre — e no dia em que uma data interessasse, já estava invisível.
 * Quando não há nada perto, isto não desenha nada.
 *
 * A data-ex vem destacada das outras porque é a única com prazo a sério: quem
 * quiser o dividendo tem de ter as ações antes desse dia, e passou, perdeu-se.
 * Nas outras duas não há nada a fazer — há só a saber.
 */

import { useFormState, useFormStatus } from "react-dom";
import {
  DATA_LABEL,
  DATA_PORQUE,
  quandoPorExtenso,
  type DataAProximar,
} from "@/lib/domain";
import { quantos } from "@/lib/texto";
import { atualizarDatasAction } from "@/app/(app)/actions/mercado";
import type { ActionState } from "@/app/(app)/actions/_tipos";

const vazio: ActionState = {};

function Botao({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-ghost px-3" disabled={pending}>
      {pending ? "A perguntar…" : label}
    </button>
  );
}

export function DatasAProximar({
  datas,
  porConsultar,
}: {
  datas: DataAProximar[];
  /** Quantos investimentos em carteira nunca foram consultados. */
  porConsultar: number;
}) {
  const [state, atualizar] = useFormState(atualizarDatasAction, vazio);

  // Nada perto e nada por perguntar: o painel não existe.
  if (datas.length === 0 && porConsultar === 0 && !state.message && !state.error) return null;

  if (datas.length === 0) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-inner bg-panel2/40 px-4 py-2">
        <p className="text-[0.8125rem] text-fg-muted">
          {porConsultar > 0 ? (
            <>
              Falta ver as datas de resultados e dividendos de{" "}
              {quantos(porConsultar, "investimento")}.
            </>
          ) : (
            <>Não há resultados nem dividendos à porta nas próximas duas semanas.</>
          )}
        </p>
        <form action={atualizar} className="flex flex-wrap items-center gap-2">
          <Botao label="Ver as datas" />
          {state.error ? (
            <span role="alert" className="text-[0.8125rem] leading-snug text-debt">
              {state.error}
            </span>
          ) : state.ok ? (
            <span className="text-[0.8125rem] text-fg-muted">{state.message}</span>
          ) : null}
        </form>
      </div>
    );
  }

  return (
    <section className="card p-5">
      <h3 className="text-sm font-medium text-fg">A caminho, nas tuas empresas</h3>

      <ul className="mt-3 space-y-2">
        {datas.map((d) => (
          <li key={`${d.assetId}-${d.tipo}`} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span
              className={`shrink-0 rounded-full border px-2 py-0.5 text-[0.8125rem] ${
                d.tipo === "ex-dividendo"
                  ? "border-warn/50 text-warn"
                  : "border-hair text-fg-muted"
              }`}
            >
              {DATA_LABEL[d.tipo]}
            </span>
            <span className="min-w-0 text-sm text-fg">{d.nome}</span>
            <span className="text-[0.8125rem] text-fg-muted">
              {quandoPorExtenso(d.emDias)}
              <span className="text-fg-muted">
                {" "}
                ({new Date(`${d.data}T00:00:00Z`).toLocaleDateString("pt-PT")})
              </span>
            </span>
            <span className="basis-full text-[0.8125rem] leading-snug text-fg-muted">
              {DATA_PORQUE[d.tipo]}
            </span>
          </li>
        ))}
      </ul>

      <form action={atualizar} className="mt-3 flex flex-wrap items-center gap-2">
        <Botao label="Atualizar datas" />
        {state.error ? (
          <span role="alert" className="text-[0.8125rem] leading-snug text-debt">
            {state.error}
          </span>
        ) : state.ok ? (
          <span className="text-[0.8125rem] text-fg-muted">{state.message}</span>
        ) : porConsultar > 0 ? (
          <span className="text-[0.8125rem] text-fg-muted">
            {porConsultar === 1 ? "Falta um investimento" : `Faltam ${porConsultar} investimentos`} por
            consultar.
          </span>
        ) : null}
      </form>
    </section>
  );
}
