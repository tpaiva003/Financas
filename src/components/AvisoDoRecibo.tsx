"use client";

import { useEffect, useRef } from "react";
import { AVISOS_RECIBO, lerAvisoRecibo } from "@/lib/aviso-recibo";

/**
 * A despesa gravou-se e o recibo não. `saida` diz como o juntar outra vez.
 *
 * Vem ao ecrã e recebe o foco: quem carregou em guardar está no fundo da página,
 * e o aviso ficava por cima, onde ninguém o via. `vez` muda a cada resposta do
 * servidor, para uma segunda falha igual à primeira também se dar por ela.
 */
export function AvisoDoRecibo({
  codigo,
  saida,
  vez,
}: {
  codigo: unknown;
  saida: string;
  vez: number;
}) {
  const aviso = lerAvisoRecibo(codigo);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    ref.current?.scrollIntoView({ block: "center" });
  }, [aviso, vez]);

  if (!aviso) return null;
  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      className="rounded-2xl border border-warn/30 bg-warn/10 p-4 text-sm"
    >
      <p className="font-medium text-fg">A despesa está gravada, mas sem este recibo.</p>
      <p className="mt-1 leading-snug text-fg-muted">
        {AVISOS_RECIBO[aviso]} {saida}
      </p>
    </div>
  );
}
