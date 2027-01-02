"use client";

import { useRef, useState, useTransition } from "react";
import { useFormState } from "react-dom";
import {
  createExpenseAction,
  previewReceiptAction,
  type ReciboPreviewState,
} from "@/app/(app)/actions/despesas";
import type { ActionState } from "@/app/(app)/actions/_tipos";
import { CampoFicheiro } from "@/components/CampoFicheiro";
import { CamposDaDespesa, FORMULARIO } from "@/components/CamposDaDespesa";
import { centsParaCampo, type Participante } from "@/lib/despesa-formulario";
import type { Category } from "@/lib/data";

const initial: ActionState = {};

export function AddExpenseForm({
  categories,
  members,
  currentMemberId,
  today,
  descriptions = [],
  isSubmitter = false,
  leituraDeRecibo = false,
}: {
  categories: Category[];
  members: Participante[];
  currentMemberId: string;
  today: string;
  descriptions?: string[];
  /** O autor é um "submitter": despesa fica pendente de aprovação. */
  isSubmitter?: boolean;
  /** A leitura assistida de recibos está configurada no servidor? */
  leituraDeRecibo?: boolean;
}) {
  const [state, formAction] = useFormState(createExpenseAction, initial);

  /**
   * A proposta lida do recibo. Preenche o formulário e MAIS NADA: quem grava
   * continua a ser o botão de guardar, com a pessoa a ver os campos primeiro.
   */
  const [proposta, setProposta] = useState<
    (NonNullable<ReciboPreviewState["proposta"]> & { chave: number }) | null
  >(null);
  const [leituraErro, setLeituraErro] = useState<string | null>(null);
  const [aLer, startLeitura] = useTransition();
  const ficheiroRef = useRef<HTMLInputElement>(null);

  function lerRecibo() {
    const ficheiro = ficheiroRef.current?.files?.[0];
    if (!ficheiro) {
      setLeituraErro("Escolhe primeiro a fotografia do recibo.");
      return;
    }
    // A fotografia ainda está a ser preparada, ou não cabe: o campo di-lo.
    if (!ficheiroRef.current?.reportValidity()) return;
    setLeituraErro(null);
    startLeitura(async () => {
      const fd = new FormData();
      fd.set("receipt", ficheiro);
      const r = await previewReceiptAction({}, fd);
      if (r.proposta) setProposta({ ...r.proposta, chave: Date.now() });
      else setLeituraErro(r.error ?? "Não consegui ler este recibo.");
    });
  }

  const recibo = (
    <div>
      <label className="label" htmlFor="receipt">Recibo (opcional)</label>
      <CampoFicheiro
        ref={ficheiroRef}
        id="receipt"
        name="receipt"
        fotografia
        accept="image/*,application/pdf"
        aoEscolher={() => setLeituraErro(null)}
        className="block w-full text-sm text-fg-muted file:mr-3 file:rounded-lg file:border-0 file:bg-panel2 file:px-3 file:py-2.5 file:text-sm file:text-fg hover:file:bg-panel2/70"
      />
      {/* Ler o recibo e preencher: o modelo propõe, os campos ficam à
          vista, e quem grava continua a ser o botão lá de baixo. */}
      {leituraDeRecibo ? (
        <div className="mt-2 space-y-2">
          <button type="button" onClick={lerRecibo} disabled={aLer} className="btn-secondary">
            {aLer ? "A ler o recibo…" : "Ler o recibo e preencher"}
          </button>
          {leituraErro ? (
            <p role="alert" className="text-[0.8125rem] text-debt">{leituraErro}</p>
          ) : null}
          {proposta ? (
            <div role="status" className="painel text-[0.8125rem] text-fg-muted">
              <p>
                Preenchi o valor, a descrição{proposta.date ? ", a data" : ""}
                {proposta.categoryId ? " e a categoria" : ""} a partir do recibo.
                <span className="text-fg"> Confere antes de guardar:</span> nada fica registado
                sem carregares em guardar.
              </p>
              {proposta.notas ? <p className="mt-1">{proposta.notas}</p> : null}
              {proposta.avisos.map((a) => (
                <p key={a} className="mt-1 text-debt">{a}</p>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );

  return (
    <form action={formAction} className={FORMULARIO}>
      <CamposDaDespesa
        categories={categories}
        members={members}
        hoje={today}
        focarValor
        descriptions={descriptions}
        soPartilhada={isSubmitter}
        reciboEmCima={leituraDeRecibo}
        recibo={recibo}
        erro={state.error}
        inicial={{
          description: "",
          amount: "",
          transactionDate: today,
          categoryId: "",
          payerId: currentMemberId,
          kind: "shared",
          splitType: "EQUAL",
          soleId: "",
          percentA: 50,
          visibleToPartner: false,
        }}
        proposta={
          proposta
            ? {
                chave: proposta.chave,
                amount: centsParaCampo(proposta.amountCents),
                description: proposta.description,
                transactionDate: proposta.date ?? today,
                categoryId: proposta.categoryId ?? "",
              }
            : null
        }
      />
    </form>
  );
}
