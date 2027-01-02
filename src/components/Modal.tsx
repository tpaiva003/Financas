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
import { Icone } from "./ui/Icones";

export function Modal({
  titulo,
  aoFechar,
  lateral = false,
  children,
}: {
  titulo: string;
  aoFechar: () => void;
  /**
   * Uma folha para ver ou mexer numa coisa da lista, e não uma pergunta.
   *
   * No computador abre encostada à direita, com a lista à vista ao lado; no
   * telemóvel sobe de baixo e ocupa a largura toda. Traz um botão de fechar,
   * porque numa folha comprida o "Cancelar" do fim não se vê.
   */
  lateral?: boolean;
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
      className={`fixed inset-0 m-0 flex h-full max-h-none w-full max-w-none items-end justify-center overscroll-contain bg-black/50 text-fg backdrop:bg-transparent ${
        lateral ? "sm:items-stretch sm:justify-end" : "p-4 backdrop-blur-sm sm:items-center"
      }`}
      onCancel={(e) => {
        // Sobe do que está lá dentro: desistir de escolher um ficheiro, ou o
        // Escape numa caixa aberta por cima, não fecha esta também.
        if (e.target !== e.currentTarget) return;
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
        className={
          lateral
            ? "folha max-h-[92dvh] w-full overflow-y-auto overscroll-contain px-5 pb-8 outline-none sm:max-h-none sm:max-w-xl sm:px-7"
            : "card max-h-[85dvh] w-full max-w-md overflow-y-auto overscroll-contain p-5 outline-none"
        }
      >
        {lateral ? (
          <div className="sticky top-0 z-10 -mx-5 mb-3 flex items-center justify-between gap-3 bg-panel px-5 pb-2 pt-4 sm:-mx-7 sm:px-7 sm:pt-6">
            <h2 id={idTitulo} className="min-w-0 font-display text-xl font-semibold tracking-tight text-fg">
              {titulo}
            </h2>
            <button
              type="button"
              onClick={aoFechar}
              aria-label="Fechar"
              className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-fg-muted hover:bg-panel2 hover:text-fg"
            >
              <Icone nome="fechar" />
            </button>
          </div>
        ) : (
          <h2 id={idTitulo} className="font-display text-lg font-semibold tracking-tight text-fg">
            {titulo}
          </h2>
        )}
        {children}
      </div>
    </dialog>
  );
}
