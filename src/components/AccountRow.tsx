"use client";

import { useEffect, useState } from "react";
import { useFormState } from "react-dom";
import { removeAccountAccessAction, deleteAccountDataAction } from "@/app/(app)/actions/conta";
import type { ActionState } from "@/app/(app)/actions/_tipos";
import type { AppUser } from "@/lib/data";
import { BotaoDeEnvio } from "./BotaoDeEnvio";
import { Modal } from "./Modal";
import { OpcaoDoMenu } from "./OpcaoDoMenu";
import { Avatar } from "./ui/Avatar";
import { MenuDeLinha } from "./ui/MenuDeLinha";

const empty: ActionState = {};

/**
 * Uma conta na consola, com as duas formas de a remover.
 *
 * São coisas diferentes e a diferença importa:
 *
 *  - **Retirar acesso** é o caso normal. A pessoa deixa de entrar, o histórico
 *    fica. As despesas dela continuam a contar para o saldo de quem partilha o
 *    ambiente, porque apagá-las desequilibrava contas alheias que já podem ter
 *    sido acertadas.
 *  - **Apagar dados** é para pedidos de RGPD. Leva a conta e os ambientes onde
 *    a pessoa estava sozinha. Ambientes partilhados ficam de pé.
 *
 * O segundo pede confirmação escrita de propósito: não tem volta.
 *
 * As duas **dizem o que aconteceu**. Antes engoliam os erros e a página
 * recarregava igual, o que fazia uma remoção falhada parecer uma remoção feita.
 */
export function AccountRow({ account }: { account: AppUser }) {
  const [aberta, setAberta] = useState<"retirar" | "apagar" | null>(null);
  const [removeState, removeAction] = useFormState(removeAccountAccessAction, empty);
  const [deleteState, deleteAction] = useFormState(deleteAccountDataAction, empty);
  const feito = deleteState.ok ? deleteState : removeState;

  useEffect(() => {
    if (removeState.ok || deleteState.ok) setAberta(null);
  }, [removeState, deleteState]);

  return (
    <li className="flex items-center gap-3 py-2.5">
      <Avatar id={account.id} nome={account.name} />
      <div className="min-w-0 flex-1">
        <p className="break-words text-sm font-medium text-fg">{account.name}</p>
        <p className="break-words text-[0.8125rem] text-fg-muted">{account.email}</p>
        {feito.ok ? <p role="status" className="mt-1 text-[0.8125rem] text-fg">{feito.message}</p> : null}
      </div>
      <MenuDeLinha rotulo={`Ações da conta de ${account.name}`}>
        <OpcaoDoMenu aoEscolher={() => setAberta("retirar")}>Retirar acesso</OpcaoDoMenu>
        <OpcaoDoMenu perigo aoEscolher={() => setAberta("apagar")}>Apagar dados</OpcaoDoMenu>
      </MenuDeLinha>

      {aberta === "retirar" ? (
        <Modal titulo={`Retirar o acesso a ${account.name}?`} aoFechar={() => setAberta(null)}>
          <p className="mt-2 text-sm text-fg-muted">
            Deixa de poder entrar. As despesas ficam, para não mudar o saldo de quem partilha
            ambientes com esta conta.
          </p>
          <Erro estado={removeState} />
          <form action={removeAction} className="mt-5 flex flex-wrap justify-end gap-2">
            <input type="hidden" hidden name="userId" value={account.id} />
            <button type="button" onClick={() => setAberta(null)} className="btn-ghost">Cancelar</button>
            <BotaoDeEnvio aEnviar="A retirar…" className="btn-secondary text-debt">Retirar acesso</BotaoDeEnvio>
          </form>
        </Modal>
      ) : null}

      {aberta === "apagar" ? (
        <Modal titulo={`Apagar os dados de ${account.name}?`} aoFechar={() => setAberta(null)}>
          <p className="mt-2 text-sm text-fg-muted">
            Apaga a conta e os ambientes onde só ela estava. Os ambientes partilhados ficam. Não dá
            para desfazer.
          </p>
          <form action={deleteAction} className="mt-4 space-y-4">
            <input type="hidden" hidden name="userId" value={account.id} />
            <div>
              <label className="label" htmlFor={`conf-${account.id}`}>
                Escreve &ldquo;apagar&rdquo; para confirmar
              </label>
              <input id={`conf-${account.id}`} name="confirmar" required className="input" autoComplete="off" />
            </div>
            <Erro estado={deleteState} />
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setAberta(null)} className="btn-ghost">Cancelar</button>
              <BotaoDeEnvio aEnviar="A apagar…" className="btn-secondary text-debt">Apagar dados</BotaoDeEnvio>
            </div>
          </form>
        </Modal>
      ) : null}
    </li>
  );
}

function Erro({ estado }: { estado: ActionState }) {
  return estado.error ? <p role="alert" className="mt-3 text-sm text-debt">{estado.error}</p> : null;
}
