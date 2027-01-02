"use client";

import { useFormState } from "react-dom";
import { probeQuotesAction, type ProbeState } from "@/app/(app)/plataforma/probe-actions";
import { BotaoDeEnvio } from "./BotaoDeEnvio";

const empty: ProbeState = {};

const CORES: Record<string, string> = {
  ok: "text-fg-muted",
  bloqueada: "text-debt",
  "simbolo-desconhecido": "text-fg-muted",
  "sem-rede": "text-debt",
  "resposta-estranha": "text-debt",
};

const FONTES: Record<string, string> = { yahoo: "Yahoo Finance", stooq: "Stooq" };

/**
 * Saber se as cotações funcionam, e porquê quando não funcionam.
 *
 * "Não encontrei cotações para este símbolo" é honesto e inútil: pode ser o
 * símbolo errado, a fonte em baixo, ou o servidor sem saída para a internet.
 * São três problemas com três soluções, e sem os distinguir não se resolve
 * nenhum. Este botão distingue-os.
 */
export function QuoteDiagnostic() {
  const [state, action] = useFormState(probeQuotesAction, empty);

  return (
    <div>
      <form action={action}>
        <BotaoDeEnvio aEnviar="A testar…" className="btn-secondary">Testar as cotações</BotaoDeEnvio>
      </form>

      {state.error ? (
        <p role="alert" className="mt-3 text-sm text-debt">{state.error}</p>
      ) : null}

      {state.probes ? (
        <>
          {/* O veredicto que interessa primeiro: alguma fonte serve? */}
          <p role="status" className="mt-4 text-sm">
            {state.probes.some((p) => p.verdict === "ok") ? (
              <span className="text-fg">
                Há fonte a funcionar:{" "}
                {[...new Set(state.probes.filter((p) => p.verdict === "ok").map((p) => FONTES[p.source] ?? p.source))].join(", ")}.
              </span>
            ) : (
              <span className="text-debt">
                Nenhuma fonte devolveu cotações. Enquanto assim for, os preços têm
                de ser escritos à mão.
              </span>
            )}
          </p>

          <details className="mt-3">
            <summary className="inline-flex min-h-[2.5rem] cursor-pointer items-center text-sm text-fg-muted hover:text-fg">
              Ver os {state.probes.length} testes
            </summary>
            <ul className="mt-2 space-y-3">
              {state.probes.map((p) => (
                <li
                  key={`${p.source}:${p.symbol}`}
                  className="border-t border-hair2 pt-3 first:border-0 first:pt-0"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className="text-sm text-fg">
                      <span className="text-fg-muted">{FONTES[p.source] ?? p.source}</span>{" "}
                      <span className="font-mono">{p.querySymbol}</span>
                    </span>
                    <span className="font-mono text-xs tnum text-fg-faint">
                      {p.httpStatus !== null ? `HTTP ${p.httpStatus} · ` : ""}
                      {p.ms} ms
                    </span>
                  </div>
                  <p className={`mt-0.5 text-sm ${CORES[p.verdict] ?? "text-fg-muted"}`}>
                    {p.message}
                  </p>
                  {p.firstLine ? (
                    <p className="mt-1 break-all font-mono text-xs text-fg-faint">
                      {p.firstLine}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          </details>
        </>
      ) : null}
    </div>
  );
}
