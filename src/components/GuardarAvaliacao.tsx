"use client";

/**
 * Guardar o estudo no funil.
 *
 * **É isto que separa uma calculadora de uma folha de cálculo a sério.** O
 * número sozinho não decide nada; o que decide é o que se faz a seguir, e é aí
 * que uma folha falha — o estudo fica no ficheiro, a decisão fica na cabeça, e
 * três meses depois já ninguém sabe se aquela empresa foi descartada por cara,
 * por má, ou se só ficou por rever.
 *
 * **Manda os pressupostos, não o resultado.** O servidor refaz a conta: aceitar
 * o número calculado aqui permitia gravar um preço ponderado que não sai dos
 * pressupostos ao lado dele, e o estudo passava a mentir sobre si próprio para
 * sempre.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { useFormState, useFormStatus } from "react-dom";
import { guardarAvaliacaoAction } from "@/app/(app)/actions/avaliacoes";
import type { ActionState } from "@/app/(app)/actions/_tipos";
import {
  ETAPAS,
  ETAPA_EXPLICACAO,
  ETAPA_LABEL,
  etapaSugerida,
  type CenarioDcf,
  type EtapaAvaliacao,
} from "@/lib/domain";
import { Modal } from "./Modal";

const vazio: ActionState = {};

function Botao() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-primary" disabled={pending}>
      {pending ? "A guardar…" : "Guardar"}
    </button>
  );
}

export function GuardarAvaliacao({
  nome,
  simbolo,
  fcfCents,
  acoes,
  dividaLiquidaCents,
  descontoPct,
  perpetuoPct,
  anos,
  margemPct,
  precoCents,
  moeda,
  cenarios,
  notas,
  aoMudarNotas,
  atrativo,
  etapaAtual,
  valuationId,
  racios,
}: {
  nome: string;
  simbolo: string;
  fcfCents: number;
  acoes: number;
  dividaLiquidaCents: number;
  descontoPct: number;
  perpetuoPct: number;
  anos: number;
  margemPct: number;
  precoCents: number | null;
  /** A moeda de todos os valores. Sem ela não se guarda. */
  moeda: string | null;
  cenarios: CenarioDcf[];
  notas: string;
  aoMudarNotas: (v: string) => void;
  atrativo: boolean | null;
  /** A fase em que a empresa já estava, quando veio do funil. */
  etapaAtual: EtapaAvaliacao | null;
  /**
   * A linha do funil a preencher, quando isto veio de lá.
   *
   * Sem ele, estudar uma empresa que já estava apontada criava um segundo
   * cartão da mesma empresa e o primeiro ficava marcado como substituído — a
   * app a duplicar o que a pessoa acabou de fazer o trabalho de ligar.
   */
  valuationId: string | null;
  /**
   * Os rácios que a busca de dados trouxe, para irem com o estudo.
   *
   * Congelam com ele: um rácio não é uma propriedade que dure, é o que a
   * empresa mostrava naquele dia. É o que permite comparar um estudo novo com
   * os anteriores do mesmo setor.
   */
  racios?: {
    setor: string | null;
    rocePct: number | null;
    margemOperacionalPct: number | null;
    margemFcfPct: number | null;
    crescimentoFcfPct: number | null;
  } | null;
}) {
  const [state, guardar] = useFormState(guardarAvaliacaoAction, vazio);
  const [aberto, setAberto] = useState(false);
  const [etapa, setEtapa] = useState<EtapaAvaliacao>("estudo");

  /**
   * O que foi guardado, para a confirmação sair assim que se mexe num número.
   *
   * Um "guardado" ao lado de pressupostos diferentes dos que lá ficaram é falso.
   */
  const agora = JSON.stringify([
    nome,
    simbolo,
    fcfCents,
    acoes,
    dividaLiquidaCents,
    descontoPct,
    perpetuoPct,
    anos,
    margemPct,
    precoCents,
    moeda,
    cenarios,
    notas,
  ]);
  const [guardado, setGuardado] = useState<string | null>(null);

  useEffect(() => {
    if (state.ok) setAberto(false);
  }, [state]);

  if (state.ok && guardado === agora) {
    return (
      <p role="status" className="text-sm leading-relaxed text-fg-muted">
        {state.message}{" "}
        <Link href="/patrimonio/avaliacoes" className="text-marca-tinta underline underline-offset-2">
          Ver o funil
        </Link>
      </p>
    );
  }

  const falta = !nome.trim()
    ? "Escreve o nome da empresa para poderes guardar."
    : !moeda
      ? "Escolhe a moeda dos valores para poderes guardar."
      : null;

  return (
    <>
      <button
        type="button"
        className="btn-primary w-full"
        disabled={falta !== null}
        aria-describedby={falta ? "guardar-falta" : undefined}
        onClick={() => {
          // A fase que o veredicto sugere, e não a que a app impõe: um DCF diz
          // se o preço serve aos pressupostos, não se a empresa se compra. Uma
          // que já foi comprada não sai de lá por o preço ter subido.
          setEtapa(etapaAtual === "comprada" ? "comprada" : etapaSugerida(atrativo));
          setAberto(true);
        }}
      >
        Guardar no funil
      </button>
      {falta ? (
        <p id="guardar-falta" className="pt-1 text-center text-xs text-fg-muted">
          {falta}
        </p>
      ) : null}
      {aberto ? (
        <Modal lateral titulo={`Guardar ${nome.trim()}`} aoFechar={() => setAberto(false)}>
          <form action={guardar} onSubmit={() => setGuardado(agora)} className="space-y-5">
            <input type="hidden" name="name" value={nome} />
            <input type="hidden" name="symbol" value={simbolo} />
            <input type="hidden" name="fcfCents" value={fcfCents} />
            <input type="hidden" name="shares" value={acoes} />
            <input type="hidden" name="netDebtCents" value={dividaLiquidaCents} />
            <input type="hidden" name="discountPct" value={descontoPct} />
            <input type="hidden" name="perpetualPct" value={perpetuoPct} />
            <input type="hidden" name="years" value={anos} />
            <input type="hidden" name="marginPct" value={margemPct} />
            {precoCents !== null ? <input type="hidden" name="priceCents" value={precoCents} /> : null}
            <input type="hidden" name="currency" value={moeda ?? ""} />
            <input type="hidden" name="scenarios" value={JSON.stringify(cenarios)} />
            <input type="hidden" name="stage" value={etapa} />
            {valuationId ? <input type="hidden" name="valuationId" value={valuationId} /> : null}
            {/* Vazios quando a busca não correu: a ação deixa-os de fora do que grava,
          para um estudo refeito à mão não apagar os rácios de uma passagem
          anterior. */}
            {racios?.setor ? <input type="hidden" name="sector" value={racios.setor} /> : null}
            {racios?.rocePct !== null && racios?.rocePct !== undefined ? (
              <input type="hidden" name="rocePct" value={racios.rocePct} />
            ) : null}
            {racios?.margemOperacionalPct !== null && racios?.margemOperacionalPct !== undefined ? (
              <input type="hidden" name="margemOperacionalPct" value={racios.margemOperacionalPct} />
            ) : null}
            {racios?.margemFcfPct !== null && racios?.margemFcfPct !== undefined ? (
              <input type="hidden" name="margemFcfPct" value={racios.margemFcfPct} />
            ) : null}
            {racios?.crescimentoFcfPct !== null && racios?.crescimentoFcfPct !== undefined ? (
              <input type="hidden" name="crescimentoFcfPct" value={racios.crescimentoFcfPct} />
            ) : null}

            <div>
              <label className="label" htmlFor="aval-etapa">
                Em que fase fica
              </label>
              <select
                id="aval-etapa"
                value={etapa}
                onChange={(e) => setEtapa(e.target.value as EtapaAvaliacao)}
                className="select"
              >
                {ETAPAS.map((e) => (
                  <option key={e} value={e}>
                    {ETAPA_LABEL[e]}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-xs text-fg-faint">{ETAPA_EXPLICACAO[etapa]}</p>
            </div>

            <div>
              <label className="label" htmlFor="aval-notas">
                Notas
              </label>
              <textarea
                id="aval-notas"
                name="notes"
                value={notas}
                onChange={(e) => aoMudarNotas(e.target.value)}
                rows={4}
                placeholder="Porque escolheste estes números, e o que rever nos próximos resultados."
                className="input min-h-[6rem] resize-y"
              />
            </div>

            <p className="text-[0.8125rem] leading-relaxed text-fg-muted">
              {valuationId
                ? "Os números ficam nesta empresa do funil e substituem os de um estudo anterior, se havia."
                : "Cria uma empresa no funil com os pressupostos de hoje, que não voltam a mudar sozinhos."}
            </p>

            {state.error ? (
              <p role="alert" className="text-sm leading-snug text-debt">
                {state.error}
              </p>
            ) : null}
            <div className="flex flex-wrap items-center gap-2">
              <Botao />
              <button type="button" className="btn-ghost" onClick={() => setAberto(false)}>
                Cancelar
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </>
  );
}
