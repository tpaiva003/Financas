"use client";

/**
 * Correr uma ação do servidor que não responde nada, e saber se resultou.
 *
 * Apagar e pausar devolvem `void`, mesmo quando não fizeram nada (ambiente
 * congelado, base de dados em baixo). Dizer "removido" só porque a ação voltou
 * era mentir nesses casos. Quem diz a verdade são os dados que chegam a seguir:
 * a linha desapareceu, ou mudou de estado. Se ao fim de uns segundos está tudo na
 * mesma, diz-se que não há confirmação.
 */

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

/** Sem novidades a esta altura, pede-se a página outra vez… */
const PEDIR_DE_NOVO_MS = 1500;
/** …e só depois se diz que não há confirmação. */
const DESISTIR_MS = 6000;

export function useAcaoConfirmada<P>({
  acao,
  feita,
  aoFazer,
}: {
  acao: (dados: FormData) => Promise<void>;
  /** Os dados que estão agora no ecrã já mostram o que se pediu? */
  feita: (pedido: P) => boolean;
  aoFazer: (pedido: P) => void;
}) {
  const router = useRouter();
  const [pedido, setPedido] = useState<P | null>(null);
  const [fase, setFase] = useState<"parada" | "a-correr" | "respondida" | "falhou">("parada");

  const resultou = pedido !== null && fase !== "parada" && fase !== "a-correr" && feita(pedido);
  const ultimoAoFazer = useRef(aoFazer);
  useEffect(() => {
    ultimoAoFazer.current = aoFazer;
  });

  useEffect(() => {
    if (pedido === null) return;
    if (resultou) {
      setFase("parada");
      setPedido(null);
      ultimoAoFazer.current(pedido);
      return;
    }
    if (fase !== "respondida") return;
    const pedir = setTimeout(() => router.refresh(), PEDIR_DE_NOVO_MS);
    const desistir = setTimeout(() => setFase("falhou"), DESISTIR_MS);
    return () => {
      clearTimeout(pedir);
      clearTimeout(desistir);
    };
  }, [pedido, resultou, fase, router]);

  async function correr(p: P, campos: Record<string, string>) {
    const dados = new FormData();
    for (const [k, v] of Object.entries(campos)) dados.set(k, v);
    setPedido(p);
    setFase("a-correr");
    try {
      await acao(dados);
      setFase("respondida");
    } catch {
      setFase("falhou");
    }
  }

  function esquecer() {
    setPedido(null);
    setFase("parada");
  }

  return {
    correr,
    esquecer,
    pedido,
    aCorrer: fase === "a-correr" || fase === "respondida",
    falhou: fase === "falhou",
  };
}
