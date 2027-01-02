"use client";

/**
 * A carteira e o índice, uma linha cada, ao longo do tempo.
 *
 * **Porque é que o número sozinho não chegava.** "Estás atrás 8 832 €" é a
 * mesma frase para duas situações opostas: quem esteve vinte mil atrás e hoje
 * está oito está a recuperar; quem esteve a par e hoje está oito atrás está a
 * perder terreno. Sem o caminho, o número não distingue as duas — e a decisão
 * que se toma a seguir é diferente.
 *
 * **As duas linhas partilham o eixo, de propósito.** São a mesma unidade — euros
 * do mesmo dinheiro — e é a distância entre elas que se veio aqui ler. Dar um
 * eixo a cada uma tornava essa distância um acidente do desenho.
 *
 * **O eixo começa em zero.** Ao contrário do gráfico do historial de uma
 * empresa, aqui não se corta: um corte exagera a distância entre as linhas, que
 * é precisamente a coisa que este gráfico existe para medir.
 */

import { useState } from "react";
import { formatCents, rumoDoDesnivel, type PontoDaComparacao } from "@/lib/domain";

const W = 320;
const H = 110;

function mesLabel(ym: string): string {
  return new Date(`${ym}-01T00:00:00Z`).toLocaleDateString("pt-PT", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  });
}

export function GraficoContraIndice({
  pontos,
  label,
}: {
  pontos: readonly PontoDaComparacao[];
  label: string;
}) {
  const [sobre, setSobre] = useState<number | null>(null);

  // Com um ponto não há caminho nenhum para mostrar, e uma linha de um ponto
  // não se distingue de um erro.
  if (pontos.length < 2) return null;

  const maximo = Math.max(...pontos.flatMap((p) => [p.carteiraCents, p.indiceCents]), 1);
  const x = (i: number) => (i / (pontos.length - 1)) * W;
  const y = (v: number) => H - (v / maximo) * (H - 6);

  const linha = (vals: number[]) =>
    vals.map((v, i) => `${i === 0 ? "M" : "L"} ${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");

  const rumo = rumoDoDesnivel(pontos);
  const ultimo = pontos[pontos.length - 1]!;
  const lido = pontos[sobre ?? pontos.length - 1]!;
  const comSinal = (v: number) => (v >= 0 ? "+" : "");

  return (
    <div className="mt-3">
      {/* A leitura num sítio fixo: uma caixa atrás do dedo tapava as linhas. */}
      <p aria-live="polite" className="mb-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-fg-muted">
        <span>{mesLabel(lido.mes)}</span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block w-4 border-t-2 border-marca-tinta" />
          Tu <span className="dinheiro font-mono tnum text-fg">{formatCents(lido.carteiraCents)}</span>
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block w-4 border-t-2 border-dashed border-fg-faint" />
          Índice <span className="dinheiro font-mono tnum text-fg">{formatCents(lido.indiceCents)}</span>
        </span>
      </p>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="h-32 w-full overflow-visible rounded-inner"
        role="img"
        aria-label={`A tua carteira contra o ${label}, de ${mesLabel(pontos[0]!.mes)} a ${mesLabel(ultimo.mes)}. As setas percorrem os meses.`}
        tabIndex={0}
        onKeyDown={(e) => {
          const passo = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
          if (passo === 0) return;
          e.preventDefault();
          const fim = pontos.length - 1;
          setSobre((i) => Math.min(fim, Math.max(0, (i ?? (passo > 0 ? -1 : fim)) + passo)));
        }}
        onBlur={() => setSobre(null)}
        onPointerLeave={() => setSobre(null)}
      >
        {/* A área entre as duas linhas é o desnível. Verde quando estás à
            frente, vermelha quando estás atrás: sem ela, é preciso medir a
            distância com os olhos. */}
        <path
          d={`${linha(pontos.map((p) => p.carteiraCents))} ${[...pontos]
            .reverse()
            .map((p, i) => `L ${x(pontos.length - 1 - i).toFixed(1)} ${y(p.indiceCents).toFixed(1)}`)
            .join(" ")} Z`}
          className={ultimo.diferencaCents >= 0 ? "fill-credit/20" : "fill-debt/20"}
        />
        <path
          d={linha(pontos.map((p) => p.indiceCents))}
          fill="none"
          strokeWidth="1.5"
          strokeDasharray="5 4"
          vectorEffect="non-scaling-stroke"
          className="stroke-fg-faint"
        />
        <path
          d={linha(pontos.map((p) => p.carteiraCents))}
          fill="none"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          className="stroke-marca-tinta"
        />
        {sobre !== null ? (
          <line
            x1={x(sobre)}
            x2={x(sobre)}
            y1={0}
            y2={H}
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
            className="stroke-fg/30"
          />
        ) : null}
        {pontos.map((p, i) => {
          const largura = W / (pontos.length - 1);
          return (
            <rect
              key={p.mes}
              x={Math.max(0, x(i) - largura / 2)}
              y={0}
              width={largura}
              height={H}
              fill="transparent"
              onPointerDown={() => setSobre(i)}
              onPointerMove={() => setSobre(i)}
            />
          );
        })}
      </svg>

      <div className="mt-1 flex justify-between text-xs text-fg-muted">
        <span>{mesLabel(pontos[0]!.mes)}</span>
        <span>{mesLabel(ultimo.mes)}</span>
      </div>

      {/* O que interessa não é o sinal, é a direção: estar atrás e a recuperar
          é diferente de estar atrás e a afastar-se, e o mesmo número serve as
          duas. */}
      {rumo ? (
        <p className="mt-2 text-[0.8125rem] text-fg-muted">
          Até {mesLabel(ultimo.mes)}, a diferença passou de{" "}
          <span className="whitespace-nowrap font-mono tnum">
            {comSinal(rumo.de)}
            <span className="dinheiro">{formatCents(rumo.de)}</span>
          </span>{" "}
          para{" "}
          <span className={`whitespace-nowrap font-mono tnum ${rumo.melhorou ? "text-credit" : "text-debt"}`}>
            {comSinal(rumo.para)}
            <span className="dinheiro">{formatCents(rumo.para)}</span>
          </span>
          {rumo.melhorou ? ": está a melhorar." : ": está a piorar."}
        </p>
      ) : null}
    </div>
  );
}
