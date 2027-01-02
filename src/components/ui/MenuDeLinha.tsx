"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { usePainelSuspenso } from "../usePainelSuspenso";
import { Icone } from "./Icones";

/**
 * As ações de uma linha, atrás de três pontos.
 *
 * Com "Corrigir" e "Remover" escritos em cada linha, o nome ficava com o que
 * sobrava: nos rendimentos eram 16 píxeis de telemóvel. As ações usam-se de vez
 * em quando, o nome lê-se sempre.
 *
 * Os filhos são `.menu-item` (ligações, botões ou formulários com um botão).
 * O que apaga pede sempre confirmação a seguir.
 */
export function MenuDeLinha({
  rotulo,
  children,
}: {
  /** De que é este menu: "Ações de Ordenado de março". */
  rotulo: string;
  children: React.ReactNode;
}) {
  const { aberto, setAberto, caixa, botao, aoPerderFoco } = usePainelSuspenso();
  const menu = useRef<HTMLDivElement>(null);
  const [paraCima, setParaCima] = useState(false);

  // Nas últimas linhas o menu abria por baixo da barra de navegação. Abre para
  // cima quando não cabe por baixo e por cima há mais espaço.
  useLayoutEffect(() => {
    if (!aberto || !menu.current || !botao.current) return;
    const b = botao.current.getBoundingClientRect();
    const barra = document.querySelector('nav[aria-label="Secções"][data-sticky]');
    const fundo = barra?.getBoundingClientRect().top || window.innerHeight;
    const altura = menu.current.offsetHeight + 8;
    setParaCima(b.bottom + altura > fundo && b.top > fundo - b.bottom);
  }, [aberto, botao]);

  return (
    <div ref={caixa} className="relative shrink-0" onBlur={aoPerderFoco}>
      <button
        ref={botao}
        type="button"
        aria-label={rotulo}
        aria-expanded={aberto}
        onClick={() => setAberto((v) => !v)}
        className="grid h-[min(2.5rem,44px)] w-[min(2.5rem,44px)] place-items-center rounded-full text-fg-muted transition-colors hover:bg-panel2 hover:text-fg"
      >
        <Icone nome="tres" tamanho={18} />
      </button>
      {aberto ? (
        <div
          ref={menu}
          className={`menu absolute right-0 z-30 w-44 ${paraCima ? "bottom-full mb-1" : "top-full mt-1"}`}
          // Escolhida a opção, o menu já fez o que tinha a fazer.
          onClick={() => setAberto(false)}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}
