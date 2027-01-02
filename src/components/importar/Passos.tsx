"use client";

import { useEffect, useRef } from "react";
import { Icone } from "../ui/Icones";

const NOMES = ["Ficheiro", "Confirmar colunas", "Rever e guardar"] as const;

export type Passo = 1 | 2 | 3;

/**
 * Onde se vai na importação. Os três passos estão sempre à vista, e volta-se a
 * um já feito carregando nele.
 */
export function Passos({
  atual,
  feito = false,
  ate = atual,
  aoIr,
}: {
  atual: Passo;
  /** Já se guardou: os três ficam dados como feitos. */
  feito?: boolean;
  /** Até que passo se pode ir sem ler o ficheiro outra vez. */
  ate?: Passo;
  aoIr: (passo: Passo) => void;
}) {
  return (
    <ol aria-label="Passos da importação" className="grid grid-cols-3 gap-2 sm:gap-3">
      {NOMES.map((nome, i) => {
        const n = (i + 1) as Passo;
        const agora = !feito && n === atual;
        const passado = feito || n < atual;
        const conteudo = (
          <>
            <span
              aria-hidden
              className={`block h-1 rounded-full ${agora || passado ? "bg-marca" : "bg-panel2"}`}
            />
            <span className="mt-2 flex items-start gap-1.5 text-[0.8125rem] leading-snug">
              {passado ? (
                <Icone nome="certo" tamanho={15} className="mt-px shrink-0 text-marca-tinta" />
              ) : (
                <span className="font-mono tnum">{n}</span>
              )}
              <span className="min-w-0">{nome}</span>
              {passado ? <span className="sr-only">(feito)</span> : null}
            </span>
          </>
        );
        const cor = agora ? "font-medium text-fg" : "text-fg-muted";
        return (
          <li key={nome} aria-current={agora ? "step" : undefined} className={cor}>
            {!feito && !agora && n <= ate ? (
              <button
                type="button"
                onClick={() => aoIr(n)}
                className="flex min-h-[2.75rem] w-full flex-col rounded-md text-left transition-colors hover:text-fg [&>span:first-child]:w-full"
              >
                {conteudo}
              </button>
            ) : (
              conteudo
            )}
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Ao mudar de passo, leva a vista e o foco para o princípio dele: a seguir a um
 * passo comprido ficava-se a olhar para o meio do seguinte.
 */
export function useInicioDoPasso<T extends HTMLElement = HTMLDivElement>(chave: unknown) {
  const topo = useRef<T>(null);
  const antes = useRef(chave);
  useEffect(() => {
    if (antes.current === chave) return;
    antes.current = chave;
    topo.current?.focus({ preventScroll: true });
    topo.current?.scrollIntoView({ block: "start" });
  }, [chave]);
  return topo;
}
