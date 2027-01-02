"use client";

/**
 * O gasto de cada mês em colunas, e na Evolução a lista dos mesmos meses por
 * baixo.
 *
 * Os valores só existiam no `<title>` de cada retângulo, que num telemóvel não
 * aparece e com o teclado também não. Agora há uma leitura em cima que diz
 * sempre o mês escolhido: toca-se, arrasta-se o dedo, passa-se o rato ou
 * usam-se as setas.
 */

import { useRef, useState } from "react";
import { formatCents, type MonthPoint } from "@/lib/domain";
import { mesPorExtenso, rotulosDosMeses, topoDoEixo, variacao } from "@/lib/domain/frase-relatorio";

/** Mais colunas do que isto deixam de se acertar com o dedo. */
const MAX_COLUNAS = 24;

const semCasas = (cents: number) => `${(cents / 100).toLocaleString("pt-PT")} €`;

export function MonthlyChart({
  meses,
  referencia = null,
  emCurso = null,
  ateAoDia = null,
  comLista = false,
}: {
  /** Meses seguidos, do mais antigo para o mais recente. */
  meses: MonthPoint[];
  referencia?: { cents: number; label: string } | null;
  /** O mês que ainda não acabou, e o dia até onde conta. */
  emCurso?: string | null;
  ateAoDia?: number | null;
  comLista?: boolean;
}) {
  const colunas = meses.slice(-MAX_COLUNAS);
  const ultimo = meses.at(-1)?.ym ?? null;
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const botoes = useRef<(HTMLButtonElement | null)[]>([]);
  const area = useRef<HTMLDivElement>(null);

  // Ao mudar o período, o mês escolhido pode já não estar na página.
  const fixo = meses.some((m) => m.ym === escolhido) ? escolhido : ultimo;
  const ativo = meses.find((m) => m.ym === (sobre ?? fixo));
  if (!ativo) return null;

  const topo = topoDoEixo(Math.max(referencia?.cents ?? 0, ...colunas.map((m) => m.totalCents)));
  const rotulos = rotulosDosMeses(colunas.map((m) => m.ym));
  const comFoco = Math.max(0, colunas.findIndex((m) => m.ym === fixo));

  const mesEm = (x: number) => {
    const r = area.current!.getBoundingClientRect();
    const i = Math.floor(((x - r.left) / r.width) * colunas.length);
    return colunas[Math.min(colunas.length - 1, Math.max(0, i))]!.ym;
  };

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <p aria-live="polite">
          <span className="block text-[0.8125rem] text-fg-muted">
            {mesPorExtenso(ativo.ym)}
            {ativo.ym === emCurso && ateAoDia ? `, até dia ${ateAoDia}` : ""}
          </span>
          <span className="mt-0.5 block font-display text-2xl font-semibold tracking-tight text-fg">
            <span className="dinheiro">{formatCents(ativo.totalCents)}</span>
          </span>
        </p>
        {referencia && referencia.cents > 0 ? (
          <p className="pb-1 text-xs text-fg-muted">
            <span aria-hidden className="mr-1.5 inline-block w-4 border-t-2 border-dashed border-fg-muted align-middle" />
            {referencia.label}: <span className="dinheiro">{formatCents(referencia.cents)}</span>
          </p>
        ) : null}
      </div>

      <div className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2.5">
        <div aria-hidden className="relative h-40 text-right text-xs text-fg-faint sm:h-44">
          {/* Dá a largura à coluna; os rótulos a sério estão presos às linhas. */}
          <span className="dinheiro invisible block h-0 whitespace-nowrap tnum">{semCasas(topo)}</span>
          {[topo, topo / 2, 0].map((v) => (
            <span
              key={v}
              className="absolute right-0 translate-y-1/2 whitespace-nowrap leading-none tnum"
              style={{ bottom: `${(v / topo) * 100}%` }}
            >
              <span className="dinheiro">{semCasas(v)}</span>
            </span>
          ))}
        </div>

        <div className="relative h-40 sm:h-44">
          {[1, 0.5, 0].map((f) => (
            <span
              key={f}
              aria-hidden
              className={`absolute inset-x-0 border-t ${f === 0 ? "border-fg-faint/50" : "border-hair2"}`}
              style={{ bottom: `${f * 100}%` }}
            />
          ))}
          <div
            ref={area}
            role="group"
            aria-label="Gasto por mês. As setas percorrem os meses."
            // Deslizar para o lado percorre os meses; para cima continua a rolar.
            className="absolute inset-0 flex touch-pan-y"
            onPointerMove={(e) =>
              e.pointerType === "mouse" ? setSobre(mesEm(e.clientX)) : setEscolhido(mesEm(e.clientX))
            }
            onPointerLeave={() => setSobre(null)}
            onKeyDown={(e) => {
              const fim = colunas.length - 1;
              const para = {
                ArrowRight: Math.min(fim, comFoco + 1),
                ArrowLeft: Math.max(0, comFoco - 1),
                Home: 0,
                End: fim,
              }[e.key];
              if (para === undefined) return;
              e.preventDefault();
              setEscolhido(colunas[para]!.ym);
              botoes.current[para]?.focus();
            }}
          >
            {colunas.map((m, i) => (
              <button
                key={m.ym}
                ref={(el) => {
                  botoes.current[i] = el;
                }}
                type="button"
                tabIndex={i === comFoco ? 0 : -1}
                aria-pressed={m.ym === fixo}
                aria-label={`${mesPorExtenso(m.ym)}: ${formatCents(m.totalCents)}`}
                onClick={() => setEscolhido(m.ym)}
                className="flex h-full min-w-0 flex-1 items-end justify-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-fg/60"
              >
                <span
                  className={`block w-[calc(100%-4px)] max-w-[1.5rem] rounded-t transition-colors duration-150 ${
                    m.ym === ativo.ym ? "bg-marca-tinta" : "bg-marca-tinta/50"
                  }`}
                  style={{ height: `${Math.max(m.totalCents > 0 ? 1 : 0, (m.totalCents / topo) * 100)}%` }}
                />
              </button>
            ))}
          </div>
          {referencia && referencia.cents > 0 ? (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-fg-muted"
              style={{ bottom: `${(referencia.cents / topo) * 100}%` }}
            />
          ) : null}
        </div>

        <span />
        <div aria-hidden className="mt-2 flex text-xs leading-tight text-fg-faint">
          {colunas.map((m, i) => (
            <span key={m.ym} className="flex min-w-0 flex-1 flex-col items-center">
              <span className={`h-4 whitespace-nowrap ${m.ym === ativo.ym ? "text-fg" : ""}`}>{rotulos[i]!.mes}</span>
              <span className="h-4 whitespace-nowrap">{rotulos[i]!.ano}</span>
            </span>
          ))}
        </div>
      </div>

      {comLista ? (
        <ul className="-mx-2 mt-4 border-t border-hair2 pt-2">
          {[...meses].reverse().map((m, i, lista) => {
            const antes = lista[i + 1];
            // Um mês a meio contra um inteiro descia sempre: era só calendário.
            const v = antes && antes.totalCents > 0 && m.ym !== emCurso ? variacao(m.totalCents, antes.totalCents) : null;
            return (
              <li key={m.ym}>
                <button
                  type="button"
                  aria-pressed={m.ym === fixo}
                  onClick={() => setEscolhido(m.ym)}
                  className={`grid min-h-[2.75rem] w-full grid-cols-[minmax(0,1fr)_auto_6.5rem] items-center gap-3 rounded-lg px-2 text-left text-sm transition-colors ${
                    m.ym === ativo.ym ? "bg-marca/15" : "hover:bg-panel2/60"
                  }`}
                >
                  <span className="min-w-0 text-fg">
                    {mesPorExtenso(m.ym)}
                    {m.ym === emCurso && ateAoDia ? (
                      <span className="text-xs text-fg-muted"> até dia {ateAoDia}</span>
                    ) : null}
                  </span>
                  {v ? (
                    <span className="text-xs text-fg-muted">
                      <span className="sr-only">{v.porExtenso} do que no mês anterior</span>
                      <span aria-hidden className="tnum">{v.seta} {v.texto}</span>
                    </span>
                  ) : (
                    <span />
                  )}
                  <span className="text-right font-mono tnum text-fg">
                    <span className="dinheiro">{formatCents(m.totalCents)}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
