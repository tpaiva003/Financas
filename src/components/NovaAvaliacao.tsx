"use client";

/**
 * Apontar uma empresa no funil, antes de haver estudo nenhum.
 *
 * **É o passo mais barato do processo e era o único que a app não suportava.**
 * O funil servia só de arquivo: uma empresa só lá entrava depois de alguém ter
 * feito um DCF completo — quando o que se faz primeiro é o oposto, apontar um
 * nome ouvido numa conversa e voltar a ele daqui a duas semanas.
 *
 * **Numa folha, e não aberto na página.** Um formulário sempre aberto no topo
 * empurra o funil para baixo, quando o que se vem fazer é olhar para ele.
 */

import { useEffect, useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { criarAvaliacaoAction } from "@/app/(app)/actions/avaliacoes";
import type { ActionState } from "@/app/(app)/actions/_tipos";
import { ETAPAS, ETAPA_LABEL } from "@/lib/domain";
import { Modal } from "./Modal";

const vazio: ActionState = {};

function Botao() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-primary" disabled={pending}>
      {pending ? "A guardar…" : "Guardar no funil"}
    </button>
  );
}

export function NovaAvaliacao({ hoje }: { hoje: string }) {
  const [state, criar] = useFormState(criarAvaliacaoAction, vazio);
  const [aberto, setAberto] = useState(false);

  // Gravou: a folha fecha-se e a confirmação fica ao lado do botão. Com ela
  // aberta e o nome ainda escrito, parecia que nada tinha acontecido, e o gesto
  // seguinte era carregar outra vez e ficar com a empresa duas vezes.
  useEffect(() => {
    if (state.ok) setAberto(false);
  }, [state]);

  const botao = (
    <button type="button" onClick={() => setAberto(true)} className="btn-primary">
      Apontar uma empresa
    </button>
  );

  // A mesma forma nos dois estados (mensagem, botão, folha), para o botão ser
  // sempre o mesmo elemento e receber o foco de volta quando a folha fecha.
  if (!aberto) {
    return (
      <>
        {state.ok ? (
          <span role="status" className="text-[0.8125rem] text-fg-muted">
            {state.message}
          </span>
        ) : null}
        {botao}
      </>
    );
  }

  return (
    <>
      {null}
      {botao}
      <Modal lateral titulo="Apontar uma empresa" aoFechar={() => setAberto(false)}>
        <form action={criar} className="space-y-4 text-left">
          <p className="text-sm leading-relaxed text-fg-muted">
            Basta o nome. O estudo fica para quando tiveres tempo.
          </p>

          <div className="grid gap-4 sm:grid-cols-2">
            <Campo id="na-nome" nome="name" label="Empresa" obrigatorio placeholder="Alphabet" />
            <Campo
              id="na-simbolo"
              nome="symbol"
              label="Símbolo na bolsa (opcional)"
              mono
              placeholder="googl.us"
            />
          </div>

          {/* O logo já não se pede: descobre-se sozinho a partir do nome, como
          nos investimentos. Sem marca reconhecível ficam as iniciais. */}
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo
              id="na-data"
              nome="studyDate"
              label="Data"
              tipo="date"
              valorInicial={hoje}
              ajuda="O dia em que a apontaste."
            />
            <div>
              <label className="label" htmlFor="na-etapa">
                Fase
              </label>
              <select id="na-etapa" name="stage" defaultValue="radar" className="select">
                {ETAPAS.map((e) => (
                  <option key={e} value={e}>
                    {ETAPA_LABEL[e]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="label" htmlFor="na-notas">
              Notas
            </label>
            <textarea
              id="na-notas"
              name="notes"
              rows={3}
              placeholder="O que te chamou a atenção, e o que queres confirmar."
              className="input min-h-[4.5rem] resize-y"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Botao />
            <button type="button" onClick={() => setAberto(false)} className="btn-ghost">
              Cancelar
            </button>
            {state.error ? (
              <span role="alert" className="text-[0.8125rem] text-debt">
                {state.error}
              </span>
            ) : null}
          </div>
        </form>
      </Modal>
    </>
  );
}

function Campo({
  id,
  nome,
  label,
  placeholder,
  tipo = "text",
  valorInicial,
  mono,
  obrigatorio,
  ajuda,
}: {
  id: string;
  nome: string;
  label: string;
  placeholder?: string;
  tipo?: string;
  valorInicial?: string;
  mono?: boolean;
  obrigatorio?: boolean;
  ajuda?: string;
}) {
  return (
    <div>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        name={nome}
        type={tipo}
        required={obrigatorio}
        defaultValue={valorInicial}
        placeholder={placeholder}
        className={`input ${mono ? "font-mono" : ""}`}
      />
      {ajuda ? <p className="mt-1 text-xs text-fg-faint">{ajuda}</p> : null}
    </div>
  );
}
