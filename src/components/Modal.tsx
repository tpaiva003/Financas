"use client";

/**
 * Uma caixa que se abre por cima de tudo e espera por uma resposta.
 *
 * **Para o que não pode passar despercebido.** A app resolve quase tudo com
 * painéis que se abrem na própria página, e é o que deve ser: interromper por
 * hábito ensina a fechar sem ler. Isto fica para as duas ou três coisas que
 * mudam alguma coisa a sério e não têm volta.
 *
 * **É um `<dialog>` aberto com `showModal()`, e não uma `div` com papel de
 * diálogo.** O foco não sai da caixa, o resto da página fica inerte, o Escape
 * fecha e o foco volta ao botão que a abriu: tudo isso é do browser. Feito à
 * mão, só metade existia — o Tab saía da caixa e continuava pelos botões que
 * estavam por baixo, sem se verem.
 */

import { useEffect, useId, useLayoutEffect, useRef } from "react";

export function Modal({
  titulo,
  aoFechar,
  children,
}: {
  titulo: string;
  aoFechar: () => void;
  children: React.ReactNode;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const painel = useRef<HTMLDivElement>(null);
  const idTitulo = useId();

  /**
   * `useLayoutEffect` por causa da saída, e não da entrada: a limpeza tem de
   * chamar o `close()` com a caixa ainda na página, que é o que devolve o foco
   * a quem a abriu. No `useEffect` já lá não está, e o foco perdia-se.
   */
  useLayoutEffect(() => {
    const d = dialogo.current;
    if (!d) return;
    if (!d.open) d.showModal();
    // Na caixa e não no primeiro botão: lê-se do princípio, e nunca se fica a
    // um Enter de confirmar o que ainda não se leu.
    painel.current?.focus();
    return () => d.close();
  }, []);

  /**
   * A página por baixo não rola enquanto isto está aberto.
   *
   * Sem isto, no telemóvel o dedo arrasta a página de trás e a caixa fica
   * a flutuar sobre conteúdo que já não é o que estava a ser falado.
   */
  useEffect(() => {
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = antes;
    };
  }, []);

  return (
    <dialog
      ref={dialogo}
      aria-labelledby={idTitulo}
      className="fixed inset-0 m-0 flex h-full max-h-none w-full max-w-none items-end justify-center bg-black/50 p-4 text-fg backdrop-blur-sm backdrop:bg-transparent sm:items-center"
      onCancel={(e) => {
        // Quem manda no aberto e fechado é o componente que a desenhou.
        e.preventDefault();
        aoFechar();
      }}
      // O fundo é o próprio `<dialog>`: um clique lá dentro tem outro alvo.
      onClick={(e) => {
        if (e.target === e.currentTarget) aoFechar();
      }}
    >
      <div
        ref={painel}
        tabIndex={-1}
        className="card max-h-[85dvh] w-full max-w-md overflow-y-auto overscroll-contain p-5 outline-none"
      >
        <h2 id={idTitulo} className="font-display text-lg font-semibold tracking-tight text-fg">
          {titulo}
        </h2>
        {children}
      </div>
    </dialog>
  );
}
