"use client";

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
          className="menu absolute right-0 top-full z-30 mt-1 w-44"
          // Escolhida a opção, o menu já fez o que tinha a fazer.
          onClick={() => setAberto(false)}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}
