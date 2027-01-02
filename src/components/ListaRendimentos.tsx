"use client";

/**
 * Os rendimentos registados, por mês.
 *
 * **Um formulário para a lista toda, e só quando se pede.** Cada linha trazia o
 * seu, fechado mas montado: quarenta linhas eram 369 campos, e ao nome sobravam
 * 16 píxeis no telemóvel. A folha e a pergunta vivem aqui e não na linha, porque
 * o menu desmonta o que tem dentro ao escolher, e porque corrigir a data muda a
 * linha de mês.
 */

import { useState } from "react";
import { deleteIncomeAction } from "@/app/(app)/actions/rendimentos";
import { formatCents } from "@/lib/domain";
import { quantos } from "@/lib/texto";
import { AvisoAqui, useAvisos } from "./AvisoGravado";
import { ConfirmarAcao, focarMenuDaLinha } from "./ConfirmarAcao";
import { IncomeForm, type RendimentoAEditar } from "./IncomeForm";
import { Modal } from "./Modal";
import { MenuDeLinha } from "./ui/MenuDeLinha";
import { useAcaoConfirmada } from "./useAcaoConfirmada";

export interface LinhaDeRendimento extends RendimentoAEditar {
  tipo: string;
  /** Por extenso, para a pergunta. Na lista o mês já está no título. */
  dia: string;
  diaDoMes: number;
}

export interface MesNaLista {
  mes: string;
  nome: string;
  totalCents: number;
  itens: LinhaDeRendimento[];
}

const MESES_A_VISTA = 6;

export function ListaRendimentos({
  meses,
  hoje,
  vazio,
}: {
  meses: MesNaLista[];
  hoje: string;
  /**
   * O que se vê sem nenhum registo. Vem para aqui, em vez de a página trocar um
   * pelo outro, porque apagar o último desmontava a lista antes de ela dizer
   * que tinha apagado.
   */
  vazio: React.ReactNode;
}) {
  const { avisar } = useAvisos();
  const [todos, setTodos] = useState(false);
  const [aCorrigir, setACorrigir] = useState<LinhaDeRendimento | null>(null);
  const [aRemover, setARemover] = useState<LinhaDeRendimento | null>(null);

  const existe = (id: string) => meses.some((m) => m.itens.some((i) => i.id === id));
  const remocao = useAcaoConfirmada<LinhaDeRendimento>({
    acao: deleteIncomeAction,
    feita: (r) => !existe(r.id),
    aoFazer: (r) => {
      setARemover(null);
      const mes = r.date.slice(0, 7);
      // Se era o único do mês, o mês também saiu da lista.
      avisar(meses.some((m) => m.mes === mes) ? `mes:${mes}` : "lista", `${r.description} removido.`);
    },
  });

  const aVista = todos ? meses : meses.slice(0, MESES_A_VISTA);
  const escondidos = meses.length - aVista.length;

  return (
    <div className="min-w-0 space-y-6">
      <AvisoAqui lugar="lista" />
      {meses.length === 0 ? vazio : null}
      {aVista.map((m, n) => (
        <section key={m.mes} aria-labelledby={`mes-${m.mes}`}>
          <div className="mb-2 flex items-baseline justify-between gap-3 px-1">
            <h2 id={`mes-${m.mes}`} className="font-display text-base font-semibold tracking-tight first-letter:uppercase">
              {m.nome}
            </h2>
            <p className="shrink-0 font-mono text-sm tnum text-fg">
              <span className="sr-only">Total: </span>
              <span className="dinheiro">{formatCents(m.totalCents)}</span>
            </p>
          </div>
          <AvisoAqui lugar={`mes:${m.mes}`} className="mb-2" />
          {/* O cartão é um plano à parte: sem subir enquanto tem um menu aberto,
              o mês seguinte desenhava-se por cima dele. */}
          <ul className="card relative divide-y divide-hair2 has-[[aria-expanded=true]]:z-20">
            {m.itens.map((i) => (
              <li key={i.id} id={`rend-${i.id}`} className="py-2.5 pl-4 pr-1.5 sm:pl-5 sm:pr-3">
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-[0.9375rem] font-medium text-fg">{i.description}</p>
                    <p className="mt-0.5 text-[0.8125rem] text-fg-muted">
                      {i.tipo} · dia {i.diaDoMes}
                      {i.recurring ? " · todos os meses" : ""}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-sm tnum text-fg">
                    <span className="dinheiro">{formatCents(i.amountCents)}</span>
                  </span>
                  <MenuDeLinha rotulo={`Ações de ${i.description}`}>
                    <button type="button" className="menu-item min-h-[2.5rem]" onClick={() => setACorrigir(i)}>
                      Corrigir
                    </button>
                    <button
                      type="button"
                      className="menu-item min-h-[2.5rem] text-debt hover:text-debt"
                      onClick={() => setARemover(i)}
                    >
                      Remover
                    </button>
                  </MenuDeLinha>
                </div>
                <AvisoAqui lugar={`linha:${i.id}`} className="mr-2 mt-2" />
              </li>
            ))}
          </ul>
        </section>
      ))}

      {escondidos > 0 ? (
        <button type="button" onClick={() => setTodos(true)} className="btn-secondary w-full sm:w-auto">
          Ver {quantos(escondidos, "mês mais antigo", "meses mais antigos")}
        </button>
      ) : null}

      {aCorrigir ? (
        <Modal
          lateral
          titulo="Corrigir rendimento"
          aoFechar={() => {
            setACorrigir(null);
            focarMenuDaLinha(`rend-${aCorrigir.id}`);
          }}
        >
          <IncomeForm
            hoje={hoje}
            existente={aCorrigir}
            aoGravar={(mensagem) => {
              setACorrigir(null);
              avisar(`linha:${aCorrigir.id}`, mensagem);
              focarMenuDaLinha(`rend-${aCorrigir.id}`);
            }}
          />
        </Modal>
      ) : null}

      {aRemover ? (
        <ConfirmarAcao
          titulo="Remover este rendimento?"
          botao="Remover"
          perigo
          aCorrer={remocao.aCorrer}
          falhou={remocao.falhou}
          aoConfirmar={() => remocao.correr(aRemover, { id: aRemover.id })}
          aoFechar={() => {
            remocao.esquecer();
            setARemover(null);
            focarMenuDaLinha(`rend-${aRemover.id}`);
          }}
        >
          <p>
            <span className="text-fg">{aRemover.description}</span>,{" "}
            <span className="dinheiro text-fg">{formatCents(aRemover.amountCents)}</span>, {aRemover.dia}.
          </p>
          <p>Deixa de contar na média e na taxa de poupança, e não dá para voltar atrás.</p>
        </ConfirmarAcao>
      ) : null}
    </div>
  );
}
