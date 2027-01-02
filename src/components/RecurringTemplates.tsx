"use client";

/**
 * O que se repete, uma linha cada, com as ações num menu.
 *
 * As folhas e as perguntas vivem aqui e não na linha: o menu desmonta o que tem
 * dentro ao escolher.
 */

import { useState } from "react";
import { recurringOpAction } from "@/app/(app)/actions/recorrentes";
import type { EstadoDaRecorrente } from "@/lib/domain/recorrentes-por-mes";
import { quantos } from "@/lib/texto";
import { AvisoAqui, useAvisos } from "./AvisoGravado";
import type { OpcaoRecorrente, RecurringEditInitial } from "./CamposDaRecorrente";
import { ConfirmarAcao, focarMenuDaLinha } from "./ConfirmarAcao";
import { EditRecurringForm } from "./EditRecurringForm";
import { Modal } from "./Modal";
import { MenuDeLinha } from "./ui/MenuDeLinha";
import { useAcaoConfirmada } from "./useAcaoConfirmada";

export interface TemplateItem {
  id: string;
  description: string;
  /** "45,00 €", "cerca de 45,00 €", ou null numa variável sem estimativa. */
  amountLabel: string | null;
  frequencyLabel: string;
  nextDate: string;
  endDate?: string | null;
  proximoDia: string;
  ultimoDia: string | null;
  estado: EstadoDaRecorrente;
  payerName: string;
  /** null sem categoria: dizê-lo em todas as linhas era só ruído. */
  categoryName: string | null;
  divisao: string;
  /** Datas que passaram e que a app cria de uma vez ao retomar. */
  emFalta: number;
  /** Valores crus para pré-preencher a edição. */
  edit: RecurringEditInitial;
}

type Op = "pause" | "resume" | "skip" | "end" | "delete";

interface Pedido {
  op: Op;
  antes: TemplateItem;
}

const PERGUNTAS: Record<Exclude<Op, "pause">, { titulo: string; botao: string }> = {
  resume: { titulo: "Retomar esta recorrente?", botao: "Retomar" },
  skip: { titulo: "Saltar a próxima?", botao: "Saltar" },
  end: { titulo: "Terminar esta recorrente?", botao: "Terminar" },
  delete: { titulo: "Apagar esta recorrente?", botao: "Apagar" },
};

/** O que uma ação muda. Igual antes e depois quer dizer que não fez nada. */
const marca = (t: TemplateItem) => `${t.estado}|${t.nextDate}|${t.endDate ?? ""}`;

export function RecurringTemplates({
  items,
  categories,
  members,
  vazio,
}: {
  items: TemplateItem[];
  categories: OpcaoRecorrente[];
  members: OpcaoRecorrente[];
  /**
   * O que se vê sem nenhuma. Vem para aqui, em vez de a página trocar um pelo
   * outro, porque apagar a última desmontava a lista antes de ela o dizer.
   */
  vazio: React.ReactNode;
}) {
  const { avisar } = useAvisos();
  const [aEditar, setAEditar] = useState<TemplateItem | null>(null);
  const [aPerguntar, setAPerguntar] = useState<Pedido | null>(null);

  const atual = (id: string) => items.find((t) => t.id === id);
  const operacao = useAcaoConfirmada<Pedido>({
    acao: recurringOpAction,
    feita: ({ op, antes }) => {
      const agora = atual(antes.id);
      return op === "delete" ? !agora : Boolean(agora && marca(agora) !== marca(antes));
    },
    aoFazer: ({ op, antes }) => {
      setAPerguntar(null);
      const agora = atual(antes.id);
      if (op === "delete" || !agora) {
        avisar("topo", `${antes.description} já não se repete. As despesas que criou ficaram.`);
        return;
      }
      avisar(
        `linha:${antes.id}`,
        op === "pause"
          ? "Em pausa. Não cria despesas até retomares."
          : op === "end"
            ? "Terminada. Não cria mais despesas."
            : op === "skip"
              ? `Saltada. A próxima é a ${agora.proximoDia}.`
              : agora.estado === "ativa"
                ? `Retomada. A próxima é a ${agora.proximoDia}.`
                : "Criadas as que faltavam. Já chegou à data de fim.",
      );
      focarMenuDaLinha(`rec-${antes.id}`);
    },
  });

  function pedir(op: Op, t: TemplateItem) {
    operacao.esquecer();
    // Pausar desfaz-se com um toque, e retomar só cria despesas se houver
    // datas passadas. Só se pergunta o que tem consequências.
    if (op === "pause" || (op === "resume" && t.emFalta === 0)) {
      void operacao.correr({ op, antes: t }, { id: t.id, op });
      return;
    }
    setAPerguntar({ op, antes: t });
  }

  return (
    <div className="min-w-0">
      {items.length === 0 ? (
        vazio
      ) : (
        <>
          <h2 className="mb-2 px-1 font-display text-base font-semibold tracking-tight">O que se repete</h2>
          <ul className="card relative divide-y divide-hair2 has-[[aria-expanded=true]]:z-20">
            {items.map((t, n) => (
              <li key={t.id} id={`rec-${t.id}`} className="py-3 pl-4 pr-1.5 sm:pl-5 sm:pr-3">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <p className={`line-clamp-2 min-w-0 text-[0.9375rem] font-medium ${t.estado === "ativa" ? "text-fg" : "text-fg-muted"}`}>
                        {t.description}
                      </p>
                      <p className={`shrink-0 text-right text-sm ${t.estado === "ativa" ? "text-fg" : "text-fg-muted"}`}>
                        {t.amountLabel ? (
                          <span className="dinheiro font-mono tnum">{t.amountLabel}</span>
                        ) : (
                          "valor variável"
                        )}
                      </p>
                    </div>
                    <p className="mt-0.5 text-[0.8125rem] text-fg-muted">
                      {t.estado === "ativa" ? (
                        <>
                          {t.frequencyLabel}, próxima a {t.proximoDia}
                          {t.ultimoDia ? `, até ${t.ultimoDia}` : ""}
                        </>
                      ) : (
                        <>
                      <span className="chip mr-1.5 text-fg">{t.estado === "pausa" ? "Em pausa" : "Terminada"}</span>
                      {t.frequencyLabel}
                    </>
                      )}
                    </p>
                    <p className="mt-0.5 text-[0.8125rem] text-fg-muted">
                      Paga {t.payerName} · {t.divisao}
                      {t.categoryName ? ` · ${t.categoryName}` : ""}
                    </p>
                  </div>
                  <MenuDeLinha rotulo={`Ações de ${t.description}`}>
                    <Opcao onClick={() => setAEditar(t)}>Editar</Opcao>
                    {t.estado === "ativa" ? <Opcao onClick={() => pedir("pause", t)}>Pausar</Opcao> : null}
                    {t.estado === "pausa" ? <Opcao onClick={() => pedir("resume", t)}>Retomar</Opcao> : null}
                    {t.estado !== "terminada" ? (
                      <>
                        <Opcao onClick={() => pedir("skip", t)}>Saltar a próxima</Opcao>
                        <Opcao onClick={() => pedir("end", t)}>Terminar</Opcao>
                      </>
                    ) : null}
                    <Opcao perigo onClick={() => pedir("delete", t)}>Apagar</Opcao>
                  </MenuDeLinha>
                </div>
                <AvisoAqui lugar={`linha:${t.id}`} className="mr-2 mt-2" />
                {/* O que não passa por uma pergunta não tem outra caixa onde falhar. */}
                {!aPerguntar && operacao.pedido?.antes.id === t.id ? (
                  operacao.falhou ? (
                    <p role="alert" className="mt-2 text-sm text-debt">
                      Não deu para confirmar que ficou feito. Vê se mudou na lista e tenta outra vez.
                    </p>
                  ) : (
                    <p role="status" className="mt-2 text-[0.8125rem] text-fg-muted">Um momento…</p>
                  )
                ) : null}
              </li>
            ))}
          </ul>
        </>
      )}

      {aEditar ? (
        <Modal
          lateral
          titulo={`Editar ${aEditar.description}`}
          aoFechar={() => {
            setAEditar(null);
            focarMenuDaLinha(`rec-${aEditar.id}`);
          }}
        >
          <EditRecurringForm
            id={aEditar.id}
            categories={categories}
            members={members}
            initial={aEditar.edit}
            aoCancelar={() => {
              setAEditar(null);
              focarMenuDaLinha(`rec-${aEditar.id}`);
            }}
            aoGravar={(mensagem) => {
              setAEditar(null);
              avisar(`linha:${aEditar.id}`, mensagem);
              focarMenuDaLinha(`rec-${aEditar.id}`);
            }}
          />
        </Modal>
      ) : null}

      {aPerguntar && aPerguntar.op !== "pause" ? (
        <ConfirmarAcao
          {...PERGUNTAS[aPerguntar.op]}
          perigo={aPerguntar.op === "delete"}
          aCorrer={operacao.aCorrer}
          falhou={operacao.falhou}
          aoConfirmar={() =>
            void operacao.correr(aPerguntar, { id: aPerguntar.antes.id, op: aPerguntar.op })
          }
          aoFechar={() => {
            operacao.esquecer();
            setAPerguntar(null);
            focarMenuDaLinha(`rec-${aPerguntar.antes.id}`);
          }}
        >
          <Consequencia op={aPerguntar.op} t={aPerguntar.antes} />
        </ConfirmarAcao>
      ) : null}
    </div>
  );
}

function Consequencia({ op, t }: { op: Op; t: TemplateItem }) {
  const nome = <span className="text-fg">{t.description}</span>;
  if (op === "skip") return <p>A de {t.proximoDia} de {nome} não é criada. As seguintes continuam.</p>;
  if (op === "end") {
    return <p>{nome} deixa de criar despesas a partir de hoje. As que já existem ficam.</p>;
  }
  if (op === "resume") {
    return (
      <>
        <p>
          Passaram {quantos(t.emFalta, "data")} enquanto {nome} esteve em pausa. Ao retomar, a app
          cria {t.emFalta === 1 ? "essa despesa" : `essas ${t.emFalta} despesas`}.
        </p>
        <p>Se não as queres, edita primeiro a próxima data.</p>
      </>
    );
  }
  return (
    <p>
      {nome} sai da lista e não cria mais despesas. As que já criou mantêm-se. Não dá para voltar
      atrás.
    </p>
  );
}

function Opcao({
  onClick,
  perigo = false,
  children,
}: {
  onClick: () => void;
  perigo?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`menu-item min-h-[2.5rem] ${perigo ? "text-debt hover:text-debt" : ""}`}
    >
      {children}
    </button>
  );
}
