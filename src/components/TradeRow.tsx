"use client";

/**
 * Um movimento de um investimento, com correção pelo meio.
 *
 * **Porquê editar e não apagar e voltar a escrever.** Uma importação de
 * corretora traz o que o ficheiro tinha, e o ficheiro engana-se: uma data
 * trocada, uma quantidade com um zero a mais, uma taxa de câmbio que não é a
 * que a corretora aplicou. Apagar e reescrever perde a linha original e obriga
 * a saber tudo de cor outra vez.
 *
 * **A correção passa pelas mesmas regras que a criação.** É a mesma ação do
 * servidor, com um `tradeId` a mais: as regras que impedem gravar dólares como
 * euros ou um movimento sem valor valem tanto a criar como a corrigir. Duas
 * validações separadas divergem ao segundo mês.
 */

import { useEffect, useState } from "react";
import { usePrivado } from "./PrivacyToggle";
import { Modal } from "./Modal";
import { Painel } from "./patrimonio/Painel";
import { MenuDeLinha } from "./ui/MenuDeLinha";
import { useFormState, useFormStatus } from "react-dom";
import { addAssetTradeAction, deleteAssetTradeAction } from "@/app/(app)/actions/movimentos";
import type { ActionState } from "@/app/(app)/actions/_tipos";
import {
  FX_CURRENCIES,
  TRADE_KIND_LABELS,
  formatCents,
  formatRate,
  lucroDoMovimento,
  type FxCurrency,
  type TradeKind,
} from "@/lib/domain";

const empty: ActionState = {};

export interface TradeRowData {
  id: string;
  date: string;
  kind: string;
  quantity?: number | null;
  amountCents: number;
  currency?: string | null;
  originalAmountCents?: number | null;
  fxRate?: number | null;
  notes?: string | null;
}

function decimal(cents?: number | null): string {
  if (cents === null || cents === undefined) return "";
  return (cents / 100).toFixed(2).replace(".", ",");
}

function fmtDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("pt-PT");
}

function Guardar() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-primary" disabled={pending}>
      {pending ? "A gravar…" : "Guardar"}
    </button>
  );
}

function Remover({ rotulo }: { rotulo: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-secondary border-debt/40 text-debt">
      {pending ? "A remover…" : rotulo}
    </button>
  );
}

export function TradeRow({
  trade: t,
  assetId,
  /** O preço por unidade de hoje, para se dizer o que a entrada valeu a pena. */
  unitPriceCents,
  /**
   * Apagar este movimento apaga o investimento inteiro?
   *
   * É verdade quando ele é o único e o ativo não tem posição escrita à mão a
   * que voltar. Quem carrega em "Remover" tem de saber isso ANTES, não depois:
   * o botão passa a pedir confirmação e a dizer o nome do que vai desaparecer.
   */
  apagaOAtivo = false,
  nomeDoAtivo,
}: {
  trade: TradeRowData;
  assetId: string;
  unitPriceCents?: number | null;
  apagaOAtivo?: boolean;
  nomeDoAtivo?: string;
}) {
  const privado = usePrivado();
  const [aberto, setAberto] = useState(false);
  const [aConfirmar, setAConfirmar] = useState(false);
  const [state, guardar] = useFormState(addAssetTradeAction, empty);
  const [moeda, setMoeda] = useState<FxCurrency>(
    (t.currency as FxCurrency) && FX_CURRENCIES.includes(t.currency as FxCurrency)
      ? (t.currency as FxCurrency)
      : "EUR",
  );

  // A linha por baixo já mostra o que ficou gravado.
  useEffect(() => {
    if (state.ok) setAberto(false);
  }, [state]);

  const estrangeira = moeda !== "EUR";
  const lucro = lucroDoMovimento(
    { kind: t.kind as TradeKind, quantity: t.quantity ?? null, amountCents: t.amountCents },
    unitPriceCents,
  );
  const entrada = t.kind === "compra" || t.kind === "custo";

  /**
   * O preço por unidade deste movimento, que substitui as unidades quando os
   * valores estão tapados.
   *
   * Não é o custo médio da posição: é o que esta linha em concreto pagou ou
   * recebeu por unidade, e é isso que a torna útil — vê-se a que preços se foi
   * comprando sem se ver quanto se comprou.
   */
  const precoUnCents =
    t.quantity && t.quantity !== 0 ? Math.round(Math.abs(t.amountCents) / Math.abs(t.quantity)) : null;

  return (
    <li className="flex items-center gap-2 py-3 pl-5 pr-2">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-fg">
          {TRADE_KIND_LABELS[t.kind as TradeKind] ?? t.kind}
          {t.quantity ? (
            <span className="ml-2 font-mono text-[0.8125rem] font-normal text-fg-muted">
              <span className="so-aberto">{String(t.quantity).replace(".", ",")} un.</span>
              {/* Tapados os valores, as unidades dão a posição de volta (a
                  cotação é pública). O preço a que se fez o negócio, não. */}
              {precoUnCents !== null ? (
                <span className="so-privado">
                  a <span className="preco-un">{formatCents(precoUnCents)}</span>
                </span>
              ) : null}
            </span>
          ) : null}
        </p>
        <p className="mt-0.5 text-[0.8125rem] text-fg-muted">
          {fmtDate(t.date)}
          {t.currency && t.originalAmountCents && t.fxRate ? (
            <>
              {" · "}
              <span className="dinheiro">{decimal(t.originalAmountCents)}</span> {t.currency} a{" "}
              {formatRate(t.fxRate)}
            </>
          ) : null}
        </p>
        {t.notes ? <p className="mt-0.5 text-[0.8125rem] text-fg-muted">{t.notes}</p> : null}
      </div>

      <div className="shrink-0 text-right">
        <p className={`font-mono text-sm tnum ${entrada ? "text-fg" : "text-credit"}`}>
          {entrada ? "" : "+"}
          <span className="dinheiro">{formatCents(t.amountCents)}</span>
        </p>
        {/*
          O que esta entrada valeu a pena até hoje. Não é FIFO nem mais-valia
          realizada: a posição desta app é a custo médio, e misturar as duas
          contabilidades no mesmo ecrã seria a de baixo a contradizer a de cima.
        */}
        {lucro ? (
          <p
            className={`font-mono text-xs tnum ${lucro.gainCents >= 0 ? "text-credit" : "text-debt"}`}
            /* O balão é a única coisa aqui que o CSS não alcança: com os
               valores tapados, dizia as unidades E o que valem hoje. */
            title={
              privado
                ? undefined
                : `Estas ${t.quantity} un. ${lucro.kind === "compra" ? "valem" : "valeriam"} hoje ${formatCents(lucro.nowCents)}.`
            }
          >
            {lucro.gainCents >= 0 ? "+" : ""}
            <span className="dinheiro">{formatCents(lucro.gainCents)}</span>
            {lucro.gainPct !== null
              ? ` (${lucro.gainCents >= 0 ? "+" : ""}${Math.round(lucro.gainPct)}%)`
              : ""}
          </p>
        ) : null}
      </div>

      <MenuDeLinha rotulo={`Ações do movimento de ${fmtDate(t.date)}`}>
        <button type="button" className="menu-item" onClick={() => setAberto(true)}>
          Editar
        </button>
        <button type="button" className="menu-item text-debt" onClick={() => setAConfirmar(true)}>
          Remover
        </button>
      </MenuDeLinha>

      {/*
        Quando este é o único movimento, o que está prestes a acontecer não é
        apagar uma linha: é o investimento inteiro a sair da carteira. A
        pergunta di-lo com o nome.
      */}
      {aConfirmar ? (
        <Modal
          titulo={apagaOAtivo ? "Apagar o único movimento?" : "Remover este movimento?"}
          aoFechar={() => setAConfirmar(false)}
        >
          <div className="mt-2 space-y-2 text-sm leading-relaxed text-fg-muted">
            {apagaOAtivo ? (
              <>
                <p>
                  Este é o único movimento
                  {nomeDoAtivo ? <> de <span className="font-medium text-fg">{nomeDoAtivo}</span></> : null}, e
                  é dele que vêm as unidades e o custo. Ao removê-lo, o investimento desaparece também da
                  carteira.
                </p>
                <p>
                  Para corrigir a data, as unidades ou o valor, usa o Editar. Se já não tens esta posição,
                  regista a venda: assim o histórico e a mais-valia ficam.
                </p>
              </>
            ) : (
              <p>
                {TRADE_KIND_LABELS[t.kind as TradeKind] ?? t.kind} de {fmtDate(t.date)}, no valor de{" "}
                <span className="dinheiro text-fg">{formatCents(t.amountCents)}</span>. As unidades, o custo e
                o ganho passam a contar sem ele. Não tem volta.
              </p>
            )}
          </div>

          <form action={deleteAssetTradeAction} className="mt-5 flex flex-wrap justify-end gap-2">
            <input type="hidden" name="id" value={t.id} />
            <input type="hidden" name="assetId" value={assetId} />
            {/* O servidor volta a confirmar as condições: isto diz que a
                pessoa foi avisada, não que o ativo pode ser apagado. */}
            {apagaOAtivo ? <input type="hidden" name="apagarAtivo" value="1" /> : null}
            <button type="button" onClick={() => setAConfirmar(false)} className="btn-ghost">
              Cancelar
            </button>
            <Remover rotulo={apagaOAtivo ? "Apagar movimento e investimento" : "Remover"} />
          </form>
        </Modal>
      ) : null}

      {aberto ? (
        <Painel titulo="Corrigir movimento" aoFechar={() => setAberto(false)}>
        <form action={guardar}>
          <input type="hidden" name="assetId" value={assetId} />
          <input type="hidden" name="tradeId" value={t.id} />

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor={`t-date-${t.id}`}>Data</label>
              <input
                id={`t-date-${t.id}`}
                name="date"
                type="date"
                defaultValue={t.date}
                required
                className="input"
              />
            </div>
            <div>
              <label className="label" htmlFor={`t-kind-${t.id}`}>Tipo</label>
              <select id={`t-kind-${t.id}`} name="kind" defaultValue={t.kind} className="select">
                {(Object.keys(TRADE_KIND_LABELS) as TradeKind[]).map((k) => (
                  <option key={k} value={k}>{TRADE_KIND_LABELS[k]}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor={`t-qty-${t.id}`}>Unidades</label>
              <input
                id={`t-qty-${t.id}`}
                name="quantity"
                inputMode="decimal"
                defaultValue={t.quantity ? String(t.quantity).replace(".", ",") : ""}
                className="input"
              />
            </div>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor={`t-amount-${t.id}`}>
                Valor{estrangeira ? ` (em ${moeda})` : ""}
              </label>
              <input
                id={`t-amount-${t.id}`}
                name="amount"
                inputMode="decimal"
                // Numa moeda estrangeira, o que se edita é o valor ORIGINAL: é
                // o que está na nota da corretora. O euro sai da taxa, como na
                // criação — senão o valor e o câmbio deixavam de bater certo.
                defaultValue={decimal(estrangeira ? t.originalAmountCents : t.amountCents)}
                className="input"
              />
            </div>
            <div>
              <label className="label" htmlFor={`t-ccy-${t.id}`}>Moeda</label>
              <select
                id={`t-ccy-${t.id}`}
                name="currency"
                value={moeda}
                onChange={(e) => setMoeda(e.target.value as FxCurrency)}
                className="select"
              >
                {FX_CURRENCIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            {estrangeira ? (
              <div>
                <label className="label" htmlFor={`t-fx-${t.id}`}>Taxa aplicada</label>
                <input
                  id={`t-fx-${t.id}`}
                  name="fxRate"
                  inputMode="decimal"
                  defaultValue={t.fxRate ? formatRate(t.fxRate) : ""}
                  className="input"
                />
                <p className="mt-1 text-[0.8125rem] text-fg-muted">
                  A da corretora, não a do BCE: é a que saiu da conta.
                </p>
              </div>
            ) : null}
          </div>

          <div className="mt-4">
            <label className="label" htmlFor={`t-notes-${t.id}`}>Nota (opcional)</label>
            <input
              id={`t-notes-${t.id}`}
              name="notes"
              maxLength={300}
              defaultValue={t.notes ?? ""}
              className="input"
            />
          </div>

          {state.error ? (
            <p role="alert" className="mt-3 text-sm text-debt">{state.error}</p>
          ) : null}

          <div className="mt-5">
            <Guardar />
          </div>
        </form>
        </Painel>
      ) : null}
    </li>
  );
}
