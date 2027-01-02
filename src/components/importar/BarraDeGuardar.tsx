"use client";

import { useFormStatus } from "react-dom";

/**
 * O total e o botão de guardar, sempre à vista enquanto se revê.
 *
 * Com oitenta linhas, o botão do fim ficava a dez ecrãs de distância. Enquanto
 * houver barra de navegação em baixo (telemóvel e tablet), assenta por cima
 * dela. O erro vem aqui dentro porque é para aqui que se está a olhar quando se
 * carrega.
 */
export function BarraDeGuardar({
  texto,
  desligado,
  erro,
  children,
}: {
  texto: string;
  desligado: boolean;
  erro?: string;
  children: React.ReactNode;
}) {
  const { pending } = useFormStatus();
  return (
    <div className="sticky bottom-[calc(min(4.75rem,84px)+env(safe-area-inset-bottom))] z-10 lg:bottom-4">
      <div className="rounded-2xl bg-panel2 p-3 shadow-[var(--shadow-card-hi),0_0_0_1px_var(--card-ring)] sm:px-5">
        {erro ? (
          <p role="alert" className="mb-3 max-h-40 overflow-y-auto text-sm text-debt">
            {erro}
          </p>
        ) : null}
        <div className="flex items-center justify-between gap-3">
          <div className="shrink-0 text-[0.8125rem] leading-snug text-fg-muted">{children}</div>
          <button type="submit" disabled={pending || desligado} className="btn-primary min-h-[2.75rem] flex-1 sm:flex-none">
            {pending ? "A guardar…" : texto}
          </button>
        </div>
      </div>
    </div>
  );
}

/** O Enter num campo da revisão não guarda tudo por engano. */
export function semEnter(e: React.KeyboardEvent) {
  if (e.key === "Enter" && e.target instanceof HTMLInputElement) e.preventDefault();
}
