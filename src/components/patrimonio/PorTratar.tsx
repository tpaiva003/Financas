import Link from "next/link";
import { AtivosDuplicados } from "@/components/AtivosDuplicados";
import { SuggestMissingSymbols } from "@/components/SuggestMissingSymbols";
import { formatCents } from "@/lib/domain";
import { quantos } from "@/lib/texto";
import type { DadosDoPatrimonio, Gralha } from "./dados";

/**
 * O que está por arrumar nos investimentos, num sítio só e antes dos números.
 *
 * Os avisos viviam espalhados dentro do grupo, que abria fechado. Enquanto
 * houver um registo a dobrar ou um preço impossível, os totais desta página
 * estão errados, e isso tem de se ver primeiro.
 */
export function PorTratar({ d }: { d: DadosDoPatrimonio }) {
  const { duplicados, gralhas, semSimbolo, semSimboloFechados } = d;
  if (duplicados.length === 0 && gralhas.length === 0 && semSimbolo === 0) return null;

  return (
    <section aria-labelledby="por-tratar" className="card border-l-4 border-warn p-5 sm:p-6">
      <h2 id="por-tratar" className="font-display text-lg font-semibold tracking-tight">
        Por tratar
      </h2>
      <div className="mt-1 divide-y divide-hair [&>*]:py-4 last:[&>*]:pb-0">
        {/* Primeiro os duplicados: enquanto houver dois registos do mesmo
            investimento, nenhum dos outros avisos vale nada em cima disso. */}
        {duplicados.length > 0 ? <AtivosDuplicados grupos={duplicados} /> : null}

        {gralhas.length > 0 ? (
          <div role="alert">
            <h3 className="text-sm font-medium text-fg">
              {quantos(gralhas.length, "investimento")} com movimentos que não batem certo
            </h3>
            <p className="mt-1 max-w-[65ch] text-sm text-fg-muted">
              Até ficarem tratados, o dinheiro que entrou e o ganho estão errados, e um investimento com
              mais vendas do que compras aparece como já fechado.
            </p>
            <ul className="mt-2">
              {gralhas.map((g) => (
                <li key={g.id}>
                  <Link
                    href={`/patrimonio/ativos/${g.id}`}
                    className="-mx-2 block rounded-inner px-2 py-2 text-sm hover:bg-panel2/50"
                  >
                    <span className="text-fg underline underline-offset-4">{g.nome}</span>
                    <span className="mt-0.5 block text-[0.8125rem] text-fg-muted">
                      <Motivos g={g} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {/* Depois de uma importação ficam dezenas de ativos sem símbolo, e sem
            símbolo não há cotação, ganho nem rentabilidade. */}
        {semSimbolo > 0 ? (
          <div>
            <h3 className="text-sm font-medium text-fg">
              {quantos(semSimbolo, "investimento")} sem símbolo de bolsa
            </h3>
            <p className="mb-3 mt-1 max-w-[65ch] text-sm text-fg-muted">
              Sem símbolo não há cotação, nem ganho, nem rentabilidade.
              {d.podeSugerir ? "" : " Escreve-o na ficha de cada um."}
              {semSimboloFechados > 0
                ? ` Há mais ${quantos(semSimboloFechados, "posição já fechada", "posições já fechadas")} sem ele, mas a essas não muda nada.`
                : ""}
            </p>
            {d.podeSugerir ? <SuggestMissingSymbols /> : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}

function Motivos({ g }: { g: Gralha }) {
  const motivos: React.ReactNode[] = [];
  if (g.porConfirmar > 0)
    motivos.push(`${quantos(g.porConfirmar, "desdobramento")} por confirmar`);
  if (g.oversold) motivos.push("mais vendas do que compras");
  for (const m of g.implausiveis)
    motivos.push(
      <>
        {new Date(`${m.date}T00:00:00Z`).toLocaleDateString("pt-PT")}:{" "}
        <span className="dinheiro">{formatCents(m.implicitoCents)}</span> por unidade,{" "}
        {Math.round(m.vezes >= 1 ? m.vezes : 1 / m.vezes)} vezes {m.vezes >= 1 ? "acima" : "abaixo"} do
        normal
      </>,
    );
  return (
    <>
      {motivos.map((m, i) => (
        <span key={i}>
          {i > 0 ? "; " : ""}
          {m}
        </span>
      ))}
    </>
  );
}
