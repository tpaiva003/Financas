"use client";

import { useEffect, useRef, useState } from "react";
import { useFormState } from "react-dom";
import {
  createCategoryAction,
  updateCategoryAction,
  deleteCategoryAction,
} from "@/app/(app)/actions/categorias";
import type { ActionState } from "@/app/(app)/actions/_tipos";
import type { Category } from "@/lib/data";
import { BotaoDeEnvio } from "./BotaoDeEnvio";
import { Modal } from "./Modal";

const empty: ActionState = {};

export function CategoriesManager({
  custom,
  defaults,
}: {
  custom: Category[];
  defaults: Category[];
}) {
  const [state, formAction] = useFormState(createCategoryAction, empty);
  const nova = useRef<HTMLFormElement>(null);

  // Criada a categoria, os campos ficam vazios para a seguinte. A ação devolve
  // um estado novo sem `ok`, e por isso compara-se com o de partida.
  useEffect(() => {
    if (state !== empty && !state.error) nova.current?.reset();
  }, [state]);

  return (
    <div className="space-y-7">
      <section>
        <h3 className="label">Deste ambiente</h3>
        {custom.length > 0 ? (
          <ul className="divide-y divide-hair2">
            {custom.map((c) => (
              <CategoryRow key={c.id} category={c} />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-fg-muted">
            Ainda não há nenhuma. Serve para o que só existe aqui, como Casamento ou Férias.
          </p>
        )}
      </section>

      <form ref={nova} action={formAction} className="space-y-3">
        <h3 className="text-sm font-medium text-fg">Nova categoria</h3>
        <Campos id="nova" />
        {state.error ? <p role="alert" className="text-sm text-debt">{state.error}</p> : null}
        <BotaoDeEnvio aEnviar="A criar…" className="btn-secondary">Criar categoria</BotaoDeEnvio>
      </form>

      <section>
        <h3 className="label">Em todos os ambientes</h3>
        <div className="flex flex-wrap gap-1.5">
          {defaults.map((c) => (
            <span key={c.id} className="chip gap-1.5">
              <Cor cor={c.color} />
              {c.icon ? `${c.icon} ` : ""}
              {c.name}
            </span>
          ))}
        </div>
      </section>
    </div>
  );
}

function Cor({ cor }: { cor: string }) {
  return <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: cor }} />;
}

function Campos({ id, category }: { id: string; category?: Category }) {
  return (
    <div className="flex items-end gap-2">
      <div className="min-w-0 flex-1">
        <label className="label" htmlFor={`cat-nome-${id}`}>Nome</label>
        <input
          id={`cat-nome-${id}`}
          name="name"
          required
          maxLength={40}
          defaultValue={category?.name}
          placeholder={category ? undefined : "Casamento"}
          className="input"
        />
      </div>
      <div className="w-14 shrink-0">
        <label className="label" htmlFor={`cat-icone-${id}`}>Ícone</label>
        <input
          id={`cat-icone-${id}`}
          name="icon"
          maxLength={4}
          defaultValue={category?.icon ?? undefined}
          placeholder="🎉"
          className="input px-2 text-center"
        />
      </div>
      <div className="w-14 shrink-0">
        <label className="label" htmlFor={`cat-cor-${id}`}>Cor</label>
        <input
          id={`cat-cor-${id}`}
          name="color"
          type="color"
          defaultValue={category?.color ?? "#7c3aed"}
          className="h-[2.625rem] w-full cursor-pointer rounded-inner border border-hair bg-panel2 p-1"
        />
      </div>
    </div>
  );
}

function CategoryRow({ category }: { category: Category }) {
  const [aEditar, setAEditar] = useState(false);
  const [aEliminar, setAEliminar] = useState(false);

  if (aEditar) {
    return (
      <li className="py-3">
        <form
          action={async (dados) => {
            await updateCategoryAction(dados);
            setAEditar(false);
          }}
          className="space-y-3"
        >
          <input type="hidden" hidden name="id" value={category.id} />
          <Campos id={category.id} category={category} />
          <div className="flex flex-wrap gap-2">
            <BotaoDeEnvio aEnviar="A guardar…" className="btn-secondary">Guardar</BotaoDeEnvio>
            <button type="button" onClick={() => setAEditar(false)} className="btn-ghost">Cancelar</button>
          </div>
        </form>
      </li>
    );
  }

  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 py-1.5">
      <span className="flex min-w-0 items-center gap-2 text-sm text-fg">
        <Cor cor={category.color} />
        <span className="min-w-0 break-words">
          {category.icon ? `${category.icon} ` : ""}
          {category.name}
        </span>
      </span>
      <span className="flex items-center">
        <button
          type="button"
          onClick={() => setAEditar(true)}
          className="btn-ghost px-3"
          aria-label={`Editar ${category.name}`}
        >
          Editar
        </button>
        <button
          type="button"
          onClick={() => setAEliminar(true)}
          className="btn-ghost px-3 text-debt hover:text-debt"
          aria-label={`Eliminar ${category.name}`}
        >
          Eliminar
        </button>
      </span>
      {aEliminar ? (
        <Modal titulo={`Eliminar ${category.name}?`} aoFechar={() => setAEliminar(false)}>
          <p className="mt-2 text-sm text-fg-muted">
            As despesas desta categoria ficam, mas sem categoria. Se tiver uma meta, a meta
            desaparece. Não dá para desfazer.
          </p>
          <form
            action={async (dados) => {
              await deleteCategoryAction(dados);
              setAEliminar(false);
            }}
            className="mt-5 flex flex-wrap justify-end gap-2"
          >
            <input type="hidden" hidden name="id" value={category.id} />
            <button type="button" onClick={() => setAEliminar(false)} className="btn-ghost">Cancelar</button>
            <BotaoDeEnvio aEnviar="A eliminar…" className="btn-secondary text-debt">Eliminar</BotaoDeEnvio>
          </form>
        </Modal>
      ) : null}
    </li>
  );
}
