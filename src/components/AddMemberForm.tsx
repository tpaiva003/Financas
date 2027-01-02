"use client";

import { useEffect, useState } from "react";
import { useFormState } from "react-dom";
import { addMemberAction } from "@/app/(app)/actions/participantes";
import type { ActionState } from "@/app/(app)/actions/_tipos";
import { BotaoDeEnvio } from "./BotaoDeEnvio";

const initial: ActionState = {};

const OPCAO = "flex min-h-[2.5rem] cursor-pointer items-center gap-3 text-sm text-fg";
const BOLA = "h-4 w-4 shrink-0 border-hair bg-panel2 accent-marca";

/**
 * O ambiente não vai no formulário.
 *
 * Ia num campo escondido, e um campo escondido é só um campo que o servidor
 * acreditava. O ambiente é agora decidido no servidor, a partir da sessão.
 */
export function AddMemberForm({ aoAcabar }: { aoAcabar: () => void }) {
  const [state, action] = useFormState(addMemberAction, initial);
  // O convite é a escolha de origem porque é o que o botão promete. Não sai por
  // engano: sem email, o formulário não se envia.
  const [convida, setConvida] = useState(true);
  const [desde, setDesde] = useState(false);

  // Sem mensagem não há mais nada a ler: a pessoa já está na lista.
  useEffect(() => {
    if (state.ok && !state.message) aoAcabar();
  }, [state, aoAcabar]);

  // Com mensagem fica aberto: pode trazer a ligação para passar em mão, quando
  // o email não sai.
  if (state.ok && state.message) {
    return (
      <div className="space-y-4">
        <p role="status" className="painel break-words text-sm text-fg">
          {state.message}
        </p>
        <button type="button" onClick={aoAcabar} className="btn-primary">
          Concluir
        </button>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-5">
      <div>
        <label className="label" htmlFor="m-name">Nome</label>
        <input id="m-name" name="name" type="text" required maxLength={80} placeholder="Ex.: Mãe" className="input" />
      </div>

      <fieldset>
        <legend className="label">Vai usar a app?</legend>
        <label className={OPCAO}>
          <input
            type="radio"
            name="grantSubmit"
            value="on"
            checked={convida}
            onChange={() => setConvida(true)}
            className={BOLA}
          />
          <span>Sim, recebe um convite e envia despesas para aprovares</span>
        </label>
        <label className={OPCAO}>
          <input
            type="radio"
            name="grantSubmit"
            value="nao"
            checked={!convida}
            onChange={() => setConvida(false)}
            className={BOLA}
          />
          <span>Não, só entra nas contas</span>
        </label>
      </fieldset>

      {convida ? (
        <div key="convite">
          <label className="label" htmlFor="m-access-email">Email para o convite</label>
          <input
            id="m-access-email"
            name="accessEmail"
            type="email"
            required
            placeholder="email@exemplo.pt"
            className="input"
            aria-describedby="m-access-nota"
          />
          <p id="m-access-nota" className="mt-1.5 text-[0.8125rem] text-fg-muted">
            A pessoa aceita no email e escolhe lá a palavra-chave.
          </p>
        </div>
      ) : (
        <div key="contacto">
          <label className="label" htmlFor="m-email">Email (opcional)</label>
          <input id="m-email" name="email" type="email" className="input" />
        </div>
      )}

      {/*
        O que fazer ao histórico. Sem esta escolha, acrescentar alguém redividia
        as despesas todas que já lá estavam: a pessoa ficava a dever a sua parte
        de jantares em que não esteve, e o saldo de quem cá estava virava-se do
        avesso sem ninguém ter mexido em nada.
      */}
      <fieldset>
        <legend className="label">Divide que despesas?</legend>
        <label className={OPCAO}>
          <input
            type="radio"
            name="participa"
            value="agora"
            defaultChecked
            onChange={() => setDesde(false)}
            className={BOLA}
          />
          <span>De hoje em diante</span>
        </label>
        <label className={OPCAO}>
          <input
            type="radio"
            name="participa"
            value="desde"
            onChange={() => setDesde(true)}
            className={BOLA}
          />
          <span>A partir de uma data</span>
        </label>
        {desde ? (
          <div className="mb-2 pl-7">
            <label className="sr-only" htmlFor="m-desde">Data a partir da qual divide</label>
            <input id="m-desde" name="participaDesde" type="date" required className="input" />
          </div>
        ) : null}
        <label className={OPCAO}>
          <input
            type="radio"
            name="participa"
            value="tudo"
            onChange={() => setDesde(false)}
            className={BOLA}
          />
          <span>Todas, incluindo as que já cá estão</span>
        </label>
        <p className="mt-1 text-[0.8125rem] text-fg-muted">
          Só conta para o que se divide em partes iguais. O que já foi acertado não muda.
        </p>
      </fieldset>

      {state.error ? (
        <p role="alert" className="rounded-xl border border-debt/30 bg-debt/10 px-4 py-3 text-sm text-debt">
          {state.error}
        </p>
      ) : null}

      <BotaoDeEnvio aEnviar={convida ? "A enviar…" : "A adicionar…"} className="btn-primary w-full sm:w-auto">
        {convida ? "Enviar convite" : "Adicionar pessoa"}
      </BotaoDeEnvio>
    </form>
  );
}
