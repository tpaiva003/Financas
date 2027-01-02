"use client";

/**
 * "Ficou gravado", dito no sítio onde se estava a olhar.
 *
 * As folhas fecham ao gravar e as linhas apagadas desaparecem, e com elas ia a
 * confirmação. O aviso vive por isso acima de tudo na página, e cada sítio
 * (`AvisoAqui`) mostra o que lhe diz respeito: por baixo do botão de criar, ou
 * na própria linha que se corrigiu.
 */

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { Icone } from "./ui/Icones";

interface Aviso {
  lugar: string;
  texto: string;
}

const Contexto = createContext<{
  aviso: Aviso | null;
  avisar: (lugar: string, texto: string) => void;
}>({ aviso: null, avisar: () => {} });

export function ComAvisos({ children }: { children: React.ReactNode }) {
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const avisar = useCallback((lugar: string, texto: string) => setAviso({ lugar, texto }), []);
  const valor = useMemo(() => ({ aviso, avisar }), [aviso, avisar]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useAvisos() {
  return useContext(Contexto);
}

export function AvisoAqui({ lugar, className = "" }: { lugar: string; className?: string }) {
  const { aviso } = useAvisos();
  if (aviso?.lugar !== lugar) return null;
  return (
    <p
      role="status"
      className={`flex items-start gap-2 rounded-inner bg-marca/15 px-3 py-2 text-sm text-fg ${className}`}
    >
      <Icone nome="certo" tamanho={16} className="mt-0.5 shrink-0 text-marca-tinta" />
      <span className="min-w-0">{aviso.texto}</span>
    </p>
  );
}
