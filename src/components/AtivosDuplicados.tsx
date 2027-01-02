"use client";

/**
 * Os investimentos registados duas vezes, e o botão para os juntar.
 *
 * **Aparece sozinho, sem se ir procurar.** Um duplicado não se denuncia: os dois
 * cartões parecem certos, cada um com o seu nome e a sua posição, e o que está
 * errado só se vê no total — que é o número em que ninguém repara estar 40%
 * acima. Escondê-lo atrás de um separador de manutenção era garantir que ficava
 * lá para sempre.
 *
 * **Quem escolhe qual fica é quem lê.** A app sugere o que tem mais movimentos,
 * porque é o que menos custa manter, mas a escolha muda para onde vão todos os
 * movimentos e qual o registo que desaparece — é do dono, não da app.
 */

import { useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { fundirAtivosAction } from "@/app/(app)/actions/patrimonio";
import type { ActionState } from "@/app/(app)/actions/_tipos";
import { quantos } from "@/lib/texto";
import type { GrupoDuplicado } from "@/lib/domain";

const vazio: ActionState = {};

function Botao({ nome }: { nome: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-secondary h-auto text-left" disabled={pending}>
      {pending ? "A juntar…" : `Juntar em "${nome}"`}
    </button>
  );
}

export function AtivosDuplicados({ grupos }: { grupos: GrupoDuplicado[] }) {
  if (grupos.length === 0) return null;

  return (
    <div>
      <h3 className="text-sm font-medium text-fg">Investimentos registados mais do que uma vez</h3>
      <p className="mt-1 max-w-[65ch] text-sm text-fg-muted">
        Têm o mesmo símbolo de bolsa. Enquanto estiverem separados, a posição aparece partida ao
        meio e a rentabilidade de cada metade sai errada.
      </p>

      <div className="mt-3 space-y-3">
        {grupos.map((g) => (
          <Grupo key={g.simbolo} grupo={g} />
        ))}
      </div>
    </div>
  );
}

function Grupo({ grupo }: { grupo: GrupoDuplicado }) {
  const [state, fundir] = useFormState(fundirAtivosAction, vazio);
  const [manterId, setManterId] = useState(grupo.sugeridoId);

  if (state.ok) {
    return (
      <p className="rounded-inner bg-marca/15 px-3 py-2 text-sm text-fg">
        {state.message}
      </p>
    );
  }

  const manter = grupo.membros.find((m) => m.ativo.id === manterId);
  // Só se juntam dois de cada vez. Com três registos, junta-se um par e o botão
  // volta a aparecer para o que sobra — é mais lento e é reversível de cabeça,
  // que é o que interessa quando o passo seguinte apaga um registo.
  const remover = grupo.membros.find((m) => m.ativo.id !== manterId);
  if (!manter || !remover) return null;

  return (
    <div className="painel">
      <p className="font-mono text-[0.8125rem] text-fg-muted">{grupo.simbolo.toUpperCase()}</p>

      <fieldset className="mt-1">
        <legend className="sr-only">Qual dos registos fica</legend>
        {grupo.membros.map((m) => (
          <label key={m.ativo.id} className="flex min-h-[2.5rem] items-center gap-3 text-sm">
            <input
              type="radio"
              name={`fica-${grupo.simbolo}`}
              checked={m.ativo.id === manterId}
              onChange={() => setManterId(m.ativo.id)}
              className="h-4 w-4 shrink-0 accent-marca"
            />
            <span className="min-w-0">
              <span className="text-fg">{m.ativo.name}</span>{" "}
              <span className="text-fg-muted">
                ({m.movimentos} {m.movimentos === 1 ? "movimento" : "movimentos"}
                {m.ativo.id === grupo.sugeridoId ? ", sugerido" : ""})
              </span>
            </span>
          </label>
        ))}
      </fieldset>

      <form action={fundir} className="mt-3 flex flex-wrap items-center gap-2">
        <input type="hidden" name="manterId" value={manterId} />
        <input type="hidden" name="removerId" value={remover.ativo.id} />
        <Botao nome={manter.ativo.name} />
        <span className="text-[0.8125rem] leading-snug text-fg-muted">
          {quantos(remover.movimentos, "movimento")} e os anexos de &ldquo;{remover.ativo.name}
          &rdquo; passam para o outro. Não se apaga movimento nenhum.
        </span>
      </form>

      {state.error ? (
        <p role="alert" className="mt-2 text-sm text-debt">
          {state.error}
        </p>
      ) : null}
    </div>
  );
}
