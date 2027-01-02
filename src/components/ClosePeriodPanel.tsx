"use client";

/**
 * Fechar o período: recolher as despesas já tratadas, com ou sem pagamento.
 *
 * É arrumação e faz-se de mês a mês, por isso é um botão secundário. As duas
 * maneiras de fechar só se distinguem pelo que acontece ao saldo, e é dentro da
 * caixa de confirmação que isso se explica, ao lado do botão que o faz.
 */

import { useState } from "react";
import { useFormStatus } from "react-dom";
import {
  settleAndPayAction,
  carryBalanceAction,
  reopenPeriodAction,
} from "@/app/(app)/actions/acertos";
import { quantos } from "@/lib/texto";
import { Modal } from "./Modal";

export function ClosePeriodPanel({
  hasBalance,
  balanceLabel,
  openCount,
  settledCount,
}: {
  hasBalance: boolean;
  balanceLabel: string;
  openCount: number;
  settledCount: number;
}) {
  const [caixa, setCaixa] = useState<"fechar" | "reabrir" | null>(null);
  const sair = () => setCaixa(null);
  if (openCount === 0 && settledCount === 0) return null;

  return (
    <section>
      <h3 className="text-[0.9375rem] font-medium">Fechar o período</h3>
      <p className="mt-0.5 text-[0.8125rem] leading-snug text-fg-muted">
        {openCount > 0
          ? `Marca ${quantos(openCount, "despesa aberta", "despesas abertas")} como ${openCount === 1 ? "liquidada" : "liquidadas"}, para começar contas novas. Nada se apaga.`
          : "Não há despesas abertas para fechar."}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {openCount > 0 ? (
          <button type="button" onClick={() => setCaixa("fechar")} className="btn-secondary">
            Fechar período
          </button>
        ) : null}
        {settledCount > 0 ? (
          <button
            type="button"
            onClick={() => setCaixa("reabrir")}
            className={openCount > 0 ? "btn-ghost" : "btn-secondary"}
          >
            Reabrir as fechadas
          </button>
        ) : null}
      </div>

      {caixa === "fechar" ? (
        <Modal titulo="Fechar o período?" aoFechar={sair}>
          <p className="mt-2 text-sm leading-relaxed text-fg-muted">
            {openCount === 1 ? "A despesa aberta fica marcada como liquidada" : `As ${openCount} despesas abertas ficam marcadas como liquidadas`}{" "}
            em Despesas. O saldo continua explicável e podes reabrir quando quiseres.
          </p>
          {hasBalance ? (
            <>
              <form action={settleAndPayAction} className="mt-5">
                <p className="mb-2 text-sm text-fg">
                  Já pagaram os <span className="dinheiro font-medium">{balanceLabel}</span> em falta?
                </p>
                <Enviar className="btn-primary w-full">Registar pagamento e fechar</Enviar>
              </form>
              <form action={carryBalanceAction} className="mt-4">
                <p className="mb-2 text-sm text-fg">Ainda não? O saldo passa para o período seguinte.</p>
                <Enviar className="btn-secondary w-full">Fechar sem pagamento</Enviar>
              </form>
              <button type="button" onClick={sair} className="btn-ghost mt-2 w-full">Cancelar</button>
            </>
          ) : (
            <form action={carryBalanceAction} className="mt-5 flex flex-wrap gap-2">
              <Enviar className="btn-primary">Fechar período</Enviar>
              <button type="button" onClick={sair} className="btn-ghost">Cancelar</button>
            </form>
          )}
        </Modal>
      ) : null}

      {caixa === "reabrir" ? (
        <Modal titulo="Reabrir as despesas fechadas?" aoFechar={sair}>
          <p className="mt-2 text-sm leading-relaxed text-fg-muted">
            {settledCount === 1
              ? "A despesa liquidada volta à lista das abertas."
              : `As ${settledCount} despesas liquidadas voltam à lista das abertas.`}{" "}
            Os pagamentos já registados ficam como estão.
          </p>
          <form action={reopenPeriodAction} className="mt-5 flex flex-wrap gap-2">
            <Enviar className="btn-primary">Reabrir</Enviar>
            <button type="button" onClick={sair} className="btn-ghost">Cancelar</button>
          </form>
        </Modal>
      ) : null}
    </section>
  );
}

function Enviar({ className, children }: { className: string; children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={className}>
      {pending ? "A processar…" : children}
    </button>
  );
}
