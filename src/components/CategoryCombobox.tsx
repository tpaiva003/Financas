"use client";

import { useId, useState } from "react";

interface Cat {
  id: string;
  name: string;
  icon?: string;
}

/**
 * Campo de categoria pesquisável: o utilizador começa a escrever e o browser
 * sugere/filtra (datalist nativo). O id da categoria correspondente vai num
 * input escondido; texto sem correspondência = sem categoria, e isso diz-se.
 */
export function CategoryCombobox({
  categories,
  name = "categoryId",
  initialId = "",
  inputId = "categoryId",
  aoMudar,
}: {
  categories: Cat[];
  name?: string;
  initialId?: string;
  inputId?: string;
  /** O id da categoria reconhecida, ou "" quando não há nenhuma. */
  aoMudar?: (id: string) => void;
}) {
  const listId = useId();
  const avisoId = useId();
  const [text, setText] = useState(categories.find((c) => c.id === initialId)?.name ?? "");

  const reconhecer = (t: string) =>
    categories.find((c) => c.name.trim().toLowerCase() === t.trim().toLowerCase())?.id ?? "";
  const id = reconhecer(text);
  const perdida = text.trim() !== "" && !id;

  return (
    <>
      <input
        id={inputId}
        list={listId}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          aoMudar?.(reconhecer(e.target.value));
        }}
        placeholder="Escreve para procurar"
        autoComplete="off"
        aria-describedby={perdida ? avisoId : undefined}
        className="input"
      />
      <datalist id={listId}>
        {categories.map((c) => (
          <option key={c.id} value={c.name}>
            {c.icon ?? ""}
          </option>
        ))}
      </datalist>
      <input type="hidden" name={name} value={id} />
      {perdida ? (
        <p id={avisoId} className="mt-1.5 text-xs text-fg-muted">
          Nenhuma categoria com esse nome. Assim fica sem categoria.
        </p>
      ) : null}
    </>
  );
}
