/**
 * As secções da consola, que abrem e fecham, juntas por assunto.
 *
 * **Porque é que a consola precisa disto.** A página tinha oito blocos empilhados
 * e crescia a cada sessão. Numa consola de administração o que se procura é
 * quase sempre **uma** coisa, e percorrer as outras sete de cada vez é o custo
 * de as ter todas na mesma página.
 *
 * **`<details>` e não estado no cliente.** Abre sem JavaScript, o browser
 * lembra-se do foco, a pesquisa da página encontra texto lá dentro, e não há
 * nada para hidratar numa página que já é servida por inteiro.
 *
 * **Cada secção diz o que tem antes de se abrir.** Um acordeão em que todos os
 * cabeçalhos se parecem obriga a abrir todos para encontrar um, que é
 * exactamente o problema que ele veio resolver. O `resumo` é o que substitui
 * essa abertura.
 */

import type { ReactNode } from "react";
import { Icone } from "./ui/Icones";

export function PlataformaGrupo({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="label">{titulo}</h2>
      {/* Sobe enquanto um menu lá dentro está aberto, para não ficar por baixo
          do grupo seguinte. */}
      <div className="card relative divide-y divide-hair2 has-[[aria-expanded=true]]:z-20">{children}</div>
    </section>
  );
}

export function PlataformaSeccao({
  titulo,
  resumo,
  nota,
  children,
}: {
  titulo: string;
  /** Uma linha com o número que se procuraria lá dentro. */
  resumo: string;
  /** O que esta secção responde, para quem não souber. Lê-se depois de abrir. */
  nota?: string;
  children: ReactNode;
}) {
  return (
    <details className="group/sec">
      <summary className="flex min-h-[3.5rem] cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 sm:px-5">
        <span className="min-w-0">
          <span className="block text-sm font-medium text-fg">{titulo}</span>
          <span className="block text-[0.8125rem] text-fg-muted">{resumo}</span>
        </span>
        <Icone
          nome="seta"
          tamanho={16}
          className="shrink-0 text-fg-faint transition-transform group-open/sec:rotate-90"
        />
      </summary>
      <div className="px-4 pb-5 pt-1 sm:px-5">
        {nota ? <p className="mb-3 max-w-[65ch] text-[0.8125rem] text-fg-muted">{nota}</p> : null}
        {children}
      </div>
    </details>
  );
}
