"use client";

/**
 * Ir a qualquer sítio a escrever, com Ctrl K (⌘K no Mac).
 *
 * A app tem vinte e tal páginas e ninguém decora onde está cada uma. Quem sabe
 * o nome do que quer não devia ter de adivinhar a secção.
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { destinos, procurar } from "@/lib/procura";
import { Icone } from "./ui/Icones";

const EVENTO = "rachar:procura";

export function abrirProcura() {
  window.dispatchEvent(new Event(EVENTO));
}

/** O botão que a abre, na barra lateral. */
export function AbrirProcura() {
  return (
    <button
      type="button"
      onClick={abrirProcura}
      className="mx-1 mt-2 flex min-h-[2.5rem] items-center gap-2.5 rounded-full border border-hair px-4 text-sm text-fg-muted transition-colors hover:border-fg/30 hover:text-fg"
    >
      <Icone nome="procurar" tamanho={16} />
      Procurar
      <kbd className="ml-auto font-sans text-xs text-fg-faint">Ctrl K</kbd>
    </button>
  );
}

export function Procura({ isAdmin }: { isAdmin: boolean }) {
  const [aberta, setAberta] = useState(false);

  useEffect(() => {
    const abrir = () => setAberta(true);
    const aoTeclar = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setAberta((v) => !v);
      }
    };
    window.addEventListener(EVENTO, abrir);
    window.addEventListener("keydown", aoTeclar);
    return () => {
      window.removeEventListener(EVENTO, abrir);
      window.removeEventListener("keydown", aoTeclar);
    };
  }, []);

  return aberta ? <Caixa isAdmin={isAdmin} aoFechar={() => setAberta(false)} /> : null;
}

function Caixa({ isAdmin, aoFechar }: { isAdmin: boolean; aoFechar: () => void }) {
  const router = useRouter();
  const dialogo = useRef<HTMLDialogElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const lista = useRef<HTMLUListElement>(null);
  const [texto, setTexto] = useState("");
  const [escolhida, setEscolhida] = useState(0);
  const todos = useMemo(() => destinos({ isAdmin }), [isAdmin]);
  const resultados = procurar(todos, texto);

  // Na limpeza a caixa ainda tem de estar na página, para o foco voltar a quem
  // a abriu. Ver `Modal`.
  useLayoutEffect(() => {
    const d = dialogo.current;
    if (d && !d.open) d.showModal();
    // Só depois de abrir: com `autoFocus`, o React punha cá o foco antes, e era
    // ao próprio campo que o browser o devolvia ao fechar.
    campo.current?.focus();
    return () => d?.close();
  }, []);

  useEffect(() => {
    lista.current?.children[escolhida]?.scrollIntoView({ block: "nearest" });
  }, [escolhida]);

  function ir(href: string) {
    aoFechar();
    router.push(href);
  }

  function aoTeclar(e: React.KeyboardEvent) {
    // A meio de compor um acento, o Enter confirma a letra e não a escolha.
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const passo = e.key === "ArrowDown" ? 1 : -1;
      setEscolhida((i) => (resultados.length ? (i + passo + resultados.length) % resultados.length : 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const r = resultados[escolhida];
      if (r) ir(r.href);
    }
  }

  return (
    <dialog
      ref={dialogo}
      aria-label="Procurar páginas e ações"
      className="fixed inset-0 m-0 flex h-full max-h-none w-full max-w-none items-start justify-center overscroll-contain bg-black/50 px-4 pt-[12svh] text-fg backdrop:bg-transparent"
      onCancel={(e) => {
        e.preventDefault();
        aoFechar();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) aoFechar();
      }}
    >
      <div className="menu w-full max-w-lg">
        <div className="flex items-center gap-3 px-3">
          <Icone nome="procurar" tamanho={18} className="shrink-0 text-fg-faint" />
          <input
            ref={campo}
            role="combobox"
            aria-expanded="true"
            aria-controls="procura-resultados"
            aria-activedescendant={resultados.length ? `procura-${escolhida}` : undefined}
            aria-label="Procurar páginas e ações"
            value={texto}
            onChange={(e) => {
              setTexto(e.target.value);
              setEscolhida(0);
            }}
            onKeyDown={aoTeclar}
            placeholder="Para onde queres ir?"
            className="h-12 w-full bg-transparent text-base text-fg outline-none placeholder:text-fg-faint"
          />
        </div>
        <ul
          ref={lista}
          id="procura-resultados"
          role="listbox"
          aria-label="Resultados"
          className="max-h-[50svh] overflow-y-auto overscroll-contain"
        >
          {resultados.map((r, i) => (
            <li
              key={`${r.label}${r.href}`}
              id={`procura-${i}`}
              role="option"
              aria-selected={i === escolhida}
              onClick={() => ir(r.href)}
              onPointerMove={() => setEscolhida(i)}
              className={`flex cursor-pointer items-center justify-between gap-3 rounded-inner px-3 py-2.5 text-sm ${
                i === escolhida ? "bg-marca/15 text-fg" : "text-fg-muted"
              }`}
            >
              {r.label}
              <span className="text-xs text-fg-faint">{r.onde}</span>
            </li>
          ))}
        </ul>
        {resultados.length === 0 ? (
          <p className="px-3 pb-4 pt-2 text-sm text-fg-muted">
            Nada com esse nome. Experimenta uma palavra mais curta.
          </p>
        ) : null}
      </div>
    </dialog>
  );
}
