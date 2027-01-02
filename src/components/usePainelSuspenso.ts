"use client";

/**
 * O comportamento de um painel que cai de um botão ("Mais", o seletor de
 * ambiente), igual nos dois.
 *
 * **O que cada um fazia sozinho, e mal.** O "Mais" fechava 150 ms depois de o
 * botão perder o foco, e quem carregava no Tab para entrar na lista via-a
 * desaparecer antes de lá chegar: com teclado, o menu não se usava. O dos
 * ambientes tinha uma cortina invisível a apanhar o clique de fora, que não
 * apanhava o Escape nem o Tab, e que com a página rolada só cobria o cabeçalho.
 *
 * Fecha com o Escape (e devolve o foco ao botão), com um clique fora, e quando
 * o foco sai do conjunto.
 */

import { useEffect, useRef, useState } from "react";

export function usePainelSuspenso() {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!aberto) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setAberto(false);
      botao.current?.focus();
    };
    const aoCarregar = (e: PointerEvent) => {
      if (!caixa.current?.contains(e.target as Node)) setAberto(false);
    };
    document.addEventListener("keydown", aoTeclar);
    document.addEventListener("pointerdown", aoCarregar);
    return () => {
      document.removeEventListener("keydown", aoTeclar);
      document.removeEventListener("pointerdown", aoCarregar);
    };
  }, [aberto]);

  /**
   * Só conta quando o foco vai para outro sítio da página. Sem destino, é um
   * clique numa zona morta (ou o Safari, que não dá foco a botões), e fechar aí
   * tirava a opção de baixo do dedo antes de o clique lhe chegar.
   */
  const aoPerderFoco = (e: React.FocusEvent) => {
    const destino = e.relatedTarget as Node | null;
    if (destino && !caixa.current?.contains(destino)) setAberto(false);
  };

  return { aberto, setAberto, caixa, botao, aoPerderFoco };
}
