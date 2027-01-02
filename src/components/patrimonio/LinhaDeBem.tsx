"use client";

/**
 * Um bem ou uma dívida, numa linha, com tudo o resto num painel.
 *
 * Cada linha trazia à vista o plano, a nota, os documentos, o editar, as setas
 * e o remover. Com seis bens era uma página inteira de controlos, e o que se
 * vem ver (o que é e quanto vale) ficava no meio. O formulário e os documentos
 * só existem com o painel aberto.
 */

import { useEffect, useState, useTransition } from "react";
import { deleteAssetAction, moverAtivoAction } from "@/app/(app)/actions/patrimonio";
import { AssetAttachments, type AnexoView } from "../AssetAttachments";
import { AssetForm, type AssetFormValues } from "../AssetForm";
import { ConfirmarAcao } from "../ConfirmarAcao";
import type { OwnershipMember } from "../OwnershipField";
import { Icone } from "../ui/Icones";
import { Painel } from "./Painel";

export interface BemDaLista {
  id: string;
  nome: string;
  /** Para ordenar. O que se vê vem em `valor`, já desenhado. */
  valorCents: number;
  /** Sem taxa é `null`, e não zero. */
  taxaPct: number | null;
  meta: React.ReactNode;
  /** O que está por resolver neste registo. Vê-se sem abrir nada. */
  aviso: React.ReactNode;
  valor: React.ReactNode;
  detalhe: React.ReactNode;
  formulario: AssetFormValues;
  /** `null` quer dizer "não consegui ler", nunca "não há nenhum". */
  anexos: AnexoView[] | null;
}

export interface OpcoesDoFormulario {
  members: OwnershipMember[];
  bensFinanciaveis: { id: string; name: string }[];
  podeLerContrato: boolean;
}

export function LinhaDeBem({ bem, aoAbrir }: { bem: BemDaLista; aoAbrir: () => void }) {
  return (
    <li>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={aoAbrir}
        className="flex min-h-[3.75rem] w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-panel2/50 focus-visible:bg-panel2/50"
      >
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-sm font-medium text-fg">{bem.nome}</span>
          {bem.meta ? <span className="mt-0.5 block text-[0.8125rem] text-fg-muted">{bem.meta}</span> : null}
          {bem.aviso ? <span className="mt-0.5 block text-[0.8125rem] text-warn">{bem.aviso}</span> : null}
        </span>
        <span className="shrink-0 font-mono text-sm tnum text-fg">{bem.valor}</span>
        <Icone nome="seta" tamanho={16} className="shrink-0 text-fg-faint" />
      </button>
    </li>
  );
}

/**
 * O detalhe de um bem, com tudo o que se lhe pode fazer.
 *
 * Vive ao lado da lista e não dentro da linha: mover reordena as linhas, e um
 * `<dialog>` que muda de sítio no documento deixa de ser modal sem avisar.
 */
export function PainelDeBem({
  bem,
  opcoes,
  mover,
  aoFechar,
}: {
  bem: BemDaLista;
  opcoes: OpcoesDoFormulario;
  /** `null` quando a lista está ordenada por outra coisa: a ordem gravada não é a que se vê. */
  mover: { primeiro: boolean; ultimo: boolean } | null;
  aoFechar: () => void;
}) {
  const [aEditar, setAEditar] = useState(false);
  const [gravado, setGravado] = useState(false);
  const [aApagar, setAApagar] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const [ocupado, correr] = useTransition();
  const [jaCorreu, setJaCorreu] = useState(false);

  // Se apagar tivesse resultado, esta linha já cá não estava. A ação não diz
  // quando falha, e ficar calado lia-se como "já está".
  useEffect(() => {
    if (!jaCorreu || ocupado) return;
    setFalhou(true);
    setJaCorreu(false);
  }, [jaCorreu, ocupado]);

  const campos = (extra: Record<string, string> = {}) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries({ id: bem.id, ...extra })) fd.set(k, v);
    return fd;
  };

  const divida = bem.formulario.kind === "divida";

  return (
    <>
      <Painel titulo={aEditar ? `Editar ${bem.nome}` : bem.nome} aoFechar={aoFechar}>
          {aEditar ? (
            <>
              <button type="button" onClick={() => setAEditar(false)} className="btn-ghost -ml-3 mb-2 px-3">
                Voltar sem gravar
              </button>
              <AssetForm
                asset={bem.formulario}
                {...opcoes}
                aoGravar={() => {
                  setAEditar(false);
                  setGravado(true);
                }}
              />
            </>
          ) : (
            <div className="space-y-6">
              {gravado ? (
                <p role="status" className="rounded-inner bg-marca/15 px-3 py-2 text-sm text-fg">
                  Ficou gravado.
                </p>
              ) : null}

              {bem.detalhe}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    setGravado(false);
                    setAEditar(true);
                  }}
                >
                  Editar
                </button>
                <button
                  type="button"
                  className="btn-secondary text-debt"
                  onClick={() => {
                    setFalhou(false);
                    setAApagar(true);
                  }}
                >
                  Remover
                </button>
                {/* Arrumar a lista pela ordem de quem olha para ela. */}
                {mover && !(mover.primeiro && mover.ultimo) ? (
                  <span className="ml-auto flex items-center">
                    <span className="mr-1 text-[0.8125rem] text-fg-muted">Mover</span>
                    {(
                      [
                        ["cima", "para cima", mover.primeiro, "-rotate-90"],
                        ["baixo", "para baixo", mover.ultimo, "rotate-90"],
                      ] as const
                    ).map(([dir, texto, naPonta, volta]) => (
                      <button
                        key={dir}
                        type="button"
                        disabled={naPonta || ocupado}
                        aria-label={`Mover ${bem.nome} ${texto}`}
                        onClick={() => correr(() => moverAtivoAction(campos({ dir })))}
                        className="grid h-11 w-11 place-items-center rounded-full text-fg-muted hover:bg-panel2 hover:text-fg disabled:opacity-30"
                      >
                        <Icone nome="seta" tamanho={18} className={volta} />
                      </button>
                    ))}
                  </span>
                ) : null}
              </div>

              <div className="border-t border-hair pt-5">
                <AssetAttachments assetId={bem.id} anexos={bem.anexos} />
              </div>
            </div>
          )}
      </Painel>

      {aApagar ? (
        <ConfirmarAcao
          titulo={divida ? "Remover esta dívida?" : "Remover este ativo?"}
          botao="Remover"
          perigo
          aCorrer={ocupado}
          falhou={falhou}
          aoFechar={() => setAApagar(false)}
          aoConfirmar={() => {
            setFalhou(false);
            correr(async () => {
              await deleteAssetAction(campos());
              setJaCorreu(true);
            });
          }}
        >
          <p>
            <span className="font-medium text-fg">{bem.nome}</span> sai do património
            {bem.anexos && bem.anexos.length > 0 ? ", com os documentos que tem" : ""}. Não tem volta.
          </p>
        </ConfirmarAcao>
      ) : null}
    </>
  );
}
