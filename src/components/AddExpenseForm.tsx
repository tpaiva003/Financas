"use client";

import { useRef, useState, useTransition } from "react";
import { useFormState, useFormStatus } from "react-dom";
import {
  createExpenseAction,
  previewReceiptAction,
  type ReciboPreviewState,
} from "@/app/(app)/actions/despesas";
import type { ActionState } from "@/app/(app)/actions/_tipos";
import { CategoryCombobox } from "@/components/CategoryCombobox";
import { ehEntrada, palavrasDoMontante } from "@/lib/domain";
import { CampoFicheiro } from "@/components/CampoFicheiro";
import { QuotaLida } from "@/components/QuotaLida";
import { parseMoneyToCents } from "@/lib/money-input";
import type { Category } from "@/lib/data";

interface MemberOpt {
  id: string;
  name: string;
}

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
  members: MemberOpt[];
  currentMemberId: string;
  today: string;
  descriptions?: string[];
  /** O autor é um "submitter": despesa fica pendente de aprovação. */
  isSubmitter?: boolean;
  /** A leitura assistida de recibos está configurada no servidor? */
  leituraDeRecibo?: boolean;
}) {
  const [state, formAction] = useFormState(createExpenseAction, initial);

  const [kind, setKind] = useState<"shared" | "personal">("shared");
  const [splitType, setSplitType] = useState<"EQUAL" | "PERCENT" | "SOLE">("EQUAL");
  const [percentA, setPercentA] = useState(50);
  const [soleId, setSoleId] = useState(members[0]?.id ?? "");
  const [amountStr, setAmountStr] = useState("");

  /**
   * A proposta lida do recibo. Preenche o formulário e MAIS NADA: quem grava
   * continua a ser o botão de guardar, com a pessoa a ver os campos primeiro.
   * A `chave` força o remount dos campos não controlados com os novos
   * defaultValue — sem tocar no que a pessoa já tiver escrito depois.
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
      if (r.proposta) {
        setProposta({ ...r.proposta, chave: Date.now() });
        setAmountStr((r.proposta.amountCents / 100).toFixed(2).replace(".", ","));
      } else {
        setLeituraErro(r.error ?? "Não consegui ler este recibo.");
      }
    });
  }

  const amountCents = parseMoneyToCents(amountStr);
  const shareA = Math.round((amountCents * percentA) / 100);
  const shareB = amountCents - shareA;
  /**
   * Um valor negativo é dinheiro que entra, e a app passa a dizê-lo.
   *
   * A conta já era esta: a divisão aplica-se ao sinal que lá está, e quem
   * recebeu fica a dever a parte do outro. O que mudava era só o ecrã, que
   * continuava a chamar-lhe despesa e a perguntar quem pagou.
   */
  const palavras = palavrasDoMontante(amountCents);
  const entrada = ehEntrada(amountCents);

  const isPair = members.length === 2;
  const a = members[0];
  const b = members[1];

  return (
    <form action={formAction} className="space-y-5">
      {state.error ? (
        <p role="alert" className="rounded-xl border border-debt/30 bg-debt/10 px-4 py-3 text-sm text-debt">
          {state.error}
        </p>
      ) : null}

      <div className="card p-6">
        <label className="label" htmlFor="amount">Valor</label>
        <div className="flex items-baseline gap-2">
          <span className="font-display text-3xl text-fg-faint">€</span>
          <input
            id="amount"
            name="amount"
            type="text"
            inputMode="decimal"
            required
            autoFocus
            value={amountStr}
            onChange={(e) => setAmountStr(e.target.value)}
            placeholder="0,00"
            className="w-full border-0 bg-transparent p-0 font-display text-5xl font-semibold tracking-tight tnum text-fg placeholder:text-fg-faint/40 focus:outline-none focus:ring-0 focus-visible:shadow-[0_2px_0_0_rgb(var(--c-fg)/0.6)]"
          />
        </div>
        <p
          className={`mt-2 font-mono text-[0.6875rem] uppercase tracking-[0.04em] ${
            entrada ? "text-credit" : "text-fg-faint"
          }`}
        >
          {entrada
            ? "Rendimento a dividir — reparte-se pela regra abaixo"
            : "Valor negativo = rendimento a dividir ou estorno"}
        </p>
      </div>

      <div className="card space-y-5 p-6">
        <div>
          <label className="label" htmlFor="description">Descrição</label>
          <input
            key={proposta ? `desc-${proposta.chave}` : "desc"}
            id="description"
            name="description"
            type="text"
            required
            list="desc-suggestions"
            autoComplete="off"
            defaultValue={proposta?.description}
            placeholder="Ex.: Continente, jantar…"
            className="input"
          />
          {descriptions.length > 0 ? (
            <datalist id="desc-suggestions">
              {descriptions.map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
          ) : null}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label" htmlFor="transactionDate">Data</label>
            <input
              key={proposta ? `data-${proposta.chave}` : "data"}
              id="transactionDate"
              name="transactionDate"
              type="date"
              defaultValue={proposta?.date ?? today}
              required
              className="input"
            />
          </div>
          <div>
            <label className="label" htmlFor="categoryId">Categoria</label>
            <CategoryCombobox
              key={proposta ? `cat-${proposta.chave}` : "cat"}
              categories={categories}
              initialId={proposta?.categoryId ?? ""}
            />
          </div>
        </div>

        <div>
          <span className="label">{palavras.quemMoveu}</span>
          <div className={`grid gap-2 ${members.length > 2 ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2"}`}>
            {members.map((m) => (
              <label
                key={m.id}
                className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-hair px-3 py-2.5 text-sm text-fg-muted transition has-[:checked]:border-fg/40 has-[:checked]:bg-panel2 has-[:checked]:text-fg"
              >
                <input
                  type="radio"
                  name="payerId"
                  value={m.id}
                  defaultChecked={m.id === currentMemberId}
                  className="sr-only"
                />
                {m.name}
              </label>
            ))}
          </div>
        </div>

        <div>
          <label className="label" htmlFor="receipt">Recibo (opcional)</label>
          <CampoFicheiro
            ref={ficheiroRef}
            id="receipt"
            name="receipt"
            fotografia
            accept="image/*,application/pdf"
            aoEscolher={() => setLeituraErro(null)}
            className="block w-full text-sm text-fg-muted file:mr-3 file:rounded-lg file:border-0 file:bg-panel2 file:px-3 file:py-2 file:text-sm file:text-fg hover:file:bg-panel2/70"
          />
          {/* Ler o recibo e preencher: o modelo propõe, os campos ficam à
              vista, e quem grava continua a ser o botão lá de baixo. */}
          {leituraDeRecibo ? (
            <div className="mt-2 space-y-2">
              <button
                type="button"
                onClick={lerRecibo}
                disabled={aLer}
                className="btn-secondary text-xs"
              >
                {aLer ? "A ler o recibo…" : "Ler o recibo e preencher"}
              </button>
              {leituraErro ? (
                <p role="alert" className="text-xs text-debt">{leituraErro}</p>
              ) : null}
              {proposta ? (
                <div className="rounded-xl border border-hair bg-panel2/40 p-3 text-xs text-fg-muted">
                  <p>
                    Preenchi o valor, a descrição{proposta.date ? ", a data" : ""}
                    {proposta.categoryId ? " e a categoria" : ""} a partir do recibo.
                    <span className="text-fg"> Confere antes de guardar:</span> nada fica
                    registado sem carregares em guardar.
                  </p>
                  {proposta.notas ? <p className="mt-1 text-fg-faint">{proposta.notas}</p> : null}
                  {proposta.avisos.map((a) => (
                    <p key={a} className="mt-1 text-debt">{a}</p>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      <div className="card space-y-5 p-6">
        {isSubmitter ? (
          <input type="hidden" name="kind" value="shared" />
        ) : (
          <div>
            <span className="label">Tipo</span>
            <div className="grid grid-cols-2 gap-2">
              <ToggleButton active={kind === "shared"} onClick={() => setKind("shared")}>Partilhada</ToggleButton>
              <ToggleButton active={kind === "personal"} onClick={() => setKind("personal")}>Pessoal</ToggleButton>
            </div>
            <input type="hidden" name="kind" value={kind} />
          </div>
        )}

        {isSubmitter || kind === "shared" ? (
          <div>
            <span className="label">Como se divide</span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <ToggleButton active={splitType === "EQUAL"} onClick={() => setSplitType("EQUAL")}>
                {isPair ? "50 / 50" : "Partes iguais"}
              </ToggleButton>
              {isPair ? (
                <ToggleButton active={splitType === "PERCENT"} onClick={() => setSplitType("PERCENT")}>
                  Percentagem
                </ToggleButton>
              ) : null}
              <ToggleButton active={splitType === "SOLE"} onClick={() => setSplitType("SOLE")}>
                Só de um(a)
              </ToggleButton>
            </div>
            <input type="hidden" name="splitType" value={splitType} />

            {splitType === "PERCENT" && a && b ? (
              <div className="mt-4">
                <div className="flex items-center justify-between font-mono text-xs text-fg-muted">
                  <QuotaLida nome={a.name} pct={percentA} cents={shareA} verbo={palavras.verboDaQuota} />
                  <QuotaLida nome={b.name} pct={100 - percentA} cents={shareB} verbo={palavras.verboDaQuota} />
                </div>
                <input type="range" min={0} max={100} step={5} value={percentA} onChange={(e) => setPercentA(Number(e.target.value))} className="mt-2 w-full accent-fg" aria-label={`Percentagem de ${a.name}`} />
                <input type="hidden" name="percentA" value={percentA} />
              </div>
            ) : null}

            {splitType === "SOLE" ? (
              <div className="mt-3">
                <p className="mb-2 text-xs text-fg-muted">De quem é, a 100% (mesmo que outro pague):</p>
                <div className="grid grid-cols-2 gap-2">
                  {members.map((m) => (
                    <label key={m.id} className="flex cursor-pointer items-center justify-center rounded-xl border border-hair px-3 py-2.5 text-sm text-fg-muted transition has-[:checked]:border-fg/40 has-[:checked]:bg-panel2 has-[:checked]:text-fg">
                      <input type="radio" name="soleMemberId" value={m.id} checked={soleId === m.id} onChange={() => setSoleId(m.id)} className="sr-only" />
                      {m.name}
                    </label>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          <label className="flex items-center gap-3 text-sm text-fg-muted">
            <input type="checkbox" name="visibleToPartner" className="h-4 w-4 rounded border-hair bg-panel2 accent-fg" />
            Tornar visível aos outros participantes
          </label>
        )}

        {/* O seletor "quem aprova" saiu: prometia um controlo que nunca
            existiu (qualquer membro pleno pode aprovar, e ainda bem — senão
            umas férias encravavam as pendentes). A frase diz o que acontece
            de facto. */}
        {isSubmitter ? (
          <div className="border-t border-hair pt-4">
            <p className="text-xs text-fg-muted">
              A despesa fica pendente até um membro pleno a aprovar.
            </p>
          </div>
        ) : null}
      </div>

      <SubmitButton texto={palavras.guardar} />
    </form>
  );
}

function ToggleButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-inner border px-3 py-2.5 text-sm font-medium transition ${
        active ? "border-fg/40 bg-panel2 text-fg" : "border-hair text-fg-muted hover:text-fg"
      }`}
    >
      {children}
    </button>
  );
}

function SubmitButton({ texto }: { texto: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary w-full py-3.5 text-base">
      {pending ? "A guardar…" : texto}
    </button>
  );
}
