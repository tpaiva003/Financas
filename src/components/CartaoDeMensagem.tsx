"use client";

import { useState, useTransition } from "react";
import {
  markMessageReadAction,
  archiveMessageAction,
  setMessageNotesAction,
} from "@/app/(app)/actions/mensagens";
import type { ContactMessage } from "@/lib/data";
import { FUSO } from "@/lib/domain";
import { BotaoDeEnvio } from "./BotaoDeEnvio";
import { InviteUserForm } from "./InviteUserForm";
import { Modal } from "./Modal";
import { OpcaoDoMenu } from "./OpcaoDoMenu";
import { MenuDeLinha } from "./ui/MenuDeLinha";

/** Um recado deixado na página pública, com o que se lhe pode fazer. */
export function CartaoDeMensagem({ m }: { m: ContactMessage }) {
  const [aConvidar, setAConvidar] = useState(false);
  const [aAnotar, setAAnotar] = useState(false);
  const [aArquivar, arquivar] = useTransition();
  const nome = m.name || "Sem nome";

  return (
    <li className={`px-4 py-4 sm:px-5 ${aArquivar ? "opacity-50" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="break-words text-[0.9375rem] font-medium text-fg">{nome}</p>
          <p className="break-words text-[0.8125rem] text-fg-muted">
            {m.email} ·{" "}
            {new Date(m.createdAt).toLocaleDateString("pt-PT", {
              timeZone: FUSO,
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </p>
        </div>
        <MenuDeLinha rotulo={`Ações da mensagem de ${nome}`}>
          <OpcaoDoMenu aoEscolher={() => setAAnotar(true)}>
            {m.notes ? "Editar nota interna" : "Escrever nota interna"}
          </OpcaoDoMenu>
          <OpcaoDoMenu aoEscolher={() => setAConvidar(true)}>Convidar para a app</OpcaoDoMenu>
          <OpcaoDoMenu
            aoEscolher={() => {
              const dados = new FormData();
              dados.set("id", m.id);
              dados.set("archived", m.archivedAt ? "false" : "true");
              arquivar(() => archiveMessageAction(dados));
            }}
          >
            {m.archivedAt ? "Tirar do arquivo" : "Arquivar"}
          </OpcaoDoMenu>
        </MenuDeLinha>
      </div>

      <p className="mt-2 max-w-[70ch] whitespace-pre-wrap break-words text-[0.9375rem] leading-relaxed text-fg">
        {m.message}
      </p>

      {m.notes ? (
        <p className="mt-3 max-w-[70ch] whitespace-pre-wrap break-words border-l-2 border-warn/50 pl-3 text-sm text-fg-muted">
          <span className="font-medium text-warn">Nota interna: </span>
          {m.notes}
        </p>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <a href={`mailto:${m.email}`} className="btn-secondary">Responder</a>
        {!m.readAt && !m.archivedAt ? (
          <form action={markMessageReadAction}>
            <input type="hidden" hidden name="id" value={m.id} />
            <BotaoDeEnvio className="btn-ghost">Marcar como lida</BotaoDeEnvio>
          </form>
        ) : null}
      </div>

      {aConvidar ? (
        <Modal lateral titulo={`Convidar ${nome}`} aoFechar={() => setAConvidar(false)}>
          <InviteUserForm defaultName={m.name ?? ""} defaultEmail={m.email} />
        </Modal>
      ) : null}
      {aAnotar ? (
        <Modal lateral titulo="Nota interna" aoFechar={() => setAAnotar(false)}>
          <form
            action={async (dados) => {
              await setMessageNotesAction(dados);
              setAAnotar(false);
            }}
            className="space-y-4"
          >
            <input type="hidden" hidden name="id" value={m.id} />
            <div>
              <label htmlFor={`notes-${m.id}`} className="label">O que foi feito, ou falta fazer</label>
              <textarea
                id={`notes-${m.id}`}
                name="notes"
                rows={5}
                maxLength={2000}
                defaultValue={m.notes ?? ""}
                className="input resize-y"
              />
              <p className="mt-1.5 text-[0.8125rem] text-fg-muted">
                {nome} não vê isto. Vazia, a nota desaparece.
              </p>
            </div>
            <BotaoDeEnvio aEnviar="A guardar…">Guardar nota</BotaoDeEnvio>
          </form>
        </Modal>
      ) : null}
    </li>
  );
}
