"use client";

/**
 * O símbolo da empresa e o botão que vai buscar as contas dela.
 *
 * **Preenche, não decide.** Todos os campos que isto escreve continuam
 * editáveis, e é de propósito: o fluxo de caixa livre dos últimos doze meses de
 * uma empresa cíclica é uma péssima base para dez anos de projeção, e quem está
 * a avaliar sabe disso melhor do que a app. O trabalho que se poupa é o de
 * copiar sete números de um relatório — não o de pensar neles.
 *
 * **Quando falha, diz porquê e não estraga o que já lá estava.** Um formulário
 * que se limpa sozinho porque a fonte não respondeu é pior do que um botão que
 * não faz nada: perde-se o que já se tinha escrito à mão.
 */

import { useEffect, useRef } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { buscarFundamentaisAction, type FundamentaisState } from "@/app/(app)/actions/avaliacoes";
import type { CambioDasContas, Fundamentais } from "@/lib/domain";

const inicial: FundamentaisState = {};

function Botao({ desativado }: { desativado: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-secondary shrink-0" disabled={pending || desativado}>
      {pending ? "A buscar…" : "Buscar contas"}
    </button>
  );
}

export function BuscarFundamentais({
  simbolo,
  aoMudar,
  aoReceber,
}: {
  simbolo: string;
  aoMudar: (v: string) => void;
  aoReceber: (dados: Fundamentais, cambio: CambioDasContas | null) => void;
}) {
  const [state, buscar] = useFormState(buscarFundamentaisAction, inicial);

  // O `useFormState` devolve o mesmo objeto até haver outra submissão, e sem
  // esta guarda o efeito voltava a escrever os campos a cada desenho — por cima
  // de qualquer correção feita à mão entretanto.
  const jaAplicado = useRef<Fundamentais | null>(null);
  const receber = useRef(aoReceber);
  receber.current = aoReceber;

  useEffect(() => {
    const d = state.dados;
    if (!d || jaAplicado.current === d) return;
    jaAplicado.current = d;
    receber.current(d, state.cambio ?? null);
  }, [state.dados, state.cambio]);

  return (
    <form action={buscar}>
      <label className="label" htmlFor="dcf-simbolo">
        Símbolo na bolsa
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id="dcf-simbolo"
          name="symbol"
          value={simbolo}
          onChange={(e) => aoMudar(e.target.value)}
          placeholder="googl.us"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-describedby="dcf-simbolo-ajuda"
          className="input min-w-0 flex-1 basis-[9rem] font-mono"
        />
        <Botao desativado={!simbolo.trim()} />
      </div>
      <p id="dcf-simbolo-ajuda" className="mt-1.5 text-xs leading-snug text-fg-faint">
        Começa por aqui: o código da empresa e o país. A busca preenche os campos, e podes corrigir
        todos.
      </p>

      {state.error ? (
        <p role="alert" className="mt-2 text-[0.8125rem] leading-snug text-debt">
          {state.error} Os campos ficam para escrever à mão.
        </p>
      ) : null}

      {state.ok && state.message ? (
        <p role="status" className="mt-2 text-[0.8125rem] leading-snug text-fg-muted">
          {state.message}
          {state.simbolo && state.simbolo !== simbolo.trim().toLowerCase() ? (
            <> Encontrei-a como <span className="font-mono text-fg">{state.simbolo}</span>.</>
          ) : null}
        </p>
      ) : null}
    </form>
  );
}
