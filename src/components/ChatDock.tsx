"use client";

/**
 * O chat, no canto, em todas as páginas.
 *
 * **Porque é que vive no layout e não numa página.** No App Router, o layout
 * não é remontado quando se muda de rota — só o `children` é. Pôr o chat aqui
 * é o que faz a conversa **sobreviver à navegação** sem uma linha de código
 * para isso: quem perguntou "o que é isto?" no património pode abrir as
 * despesas e continuar a falar. Se estivesse dentro de uma página, cada
 * navegação apagava tudo.
 *
 * **O que ele sabe.** Um resumo do ambiente inteiro — património, dívidas com
 * taxa e prestação, despesa média por categoria, rendimento, evolução, e o
 * saldo entre as pessoas — calculado no servidor a cada pergunta, por código
 * com testes. Vai também a página onde a pessoa está, para se poder falar do
 * que ela tem à frente.
 *
 * **A conversa não fica guardada.** Vive nesta aba e vai e volta em cada
 * pedido. Fechar a app apaga-a.
 */

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useFormState, useFormStatus } from "react-dom";
import { EVENTO_CONVERSA } from "./conversa-evento";
import { conversarAction, type ConversaState } from "@/app/(app)/actions/conversa";

const vazio: ConversaState = {};

/**
 * As primeiras perguntas.
 *
 * Escolhidas para mostrar o alcance em três frases: uma que atravessa tudo,
 * uma de despesa partilhada, uma de dívida contra património. Quem chega a um
 * campo de texto vazio não sabe o que pode perguntar, e uma caixa vazia numa
 * app de dinheiro é intimidante.
 */
const SUGESTOES = [
  "O que é que salta à vista nas minhas contas?",
  "Quem me deve o quê?",
  "A minha dívida é cara ao pé do que tenho parado?",
  "Onde é que gasto mais do que penso?",
];

function Enviar() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-primary shrink-0 text-xs" disabled={pending}>
      {pending ? "A pensar…" : "Enviar"}
    </button>
  );
}

/**
 * A resposta chega como texto. Os parágrafos são separados por linhas em
 * branco; não se interpreta markdown, que num painel estreito faz mais mal do
 * que bem.
 */
function Texto({ children }: { children: string }) {
  return (
    <>
      {children.split("\n").map((linha, i) => (
        <span key={i} className="block">
          {linha || " "}
        </span>
      ))}
    </>
  );
}

export function ChatDock() {
  const [aberto, setAberto] = useState(false);
  const [state, enviar] = useFormState(conversarAction, vazio);
  const pathname = usePathname();
  const campo = useRef<HTMLTextAreaElement>(null);
  /** Quem abriu, para lhe devolver o foco ao fechar. */
  const quemAbriu = useRef<HTMLElement | null>(null);
  const fundo = useRef<HTMLDivElement>(null);

  const mensagens = state.mensagens ?? [];
  const porResponder = mensagens.length > 0 && mensagens[mensagens.length - 1]!.role === "user";

  /** Fecha e devolve o foco a quem abriu: o painel leva-o consigo ao sair. */
  function fechar() {
    setAberto(false);
    quemAbriu.current?.focus();
  }

  // Os botões que a abrem estão no cabeçalho e na barra lateral.
  useEffect(() => {
    const alternar = () => {
      quemAbriu.current = document.activeElement as HTMLElement | null;
      setAberto((v) => !v);
    };
    window.addEventListener(EVENTO_CONVERSA, alternar);
    return () => window.removeEventListener(EVENTO_CONVERSA, alternar);
  }, []);

  // Limpar o campo e descer ao fim quando a conversa cresce.
  useEffect(() => {
    if (state.ok && campo.current) campo.current.value = "";
    fundo.current?.scrollIntoView({ block: "end" });
  }, [state]);

  // Fechar com Escape é o que toda a gente tenta primeiro num painel destes.
  useEffect(() => {
    if (!aberto) return;
    // Quem abre isto vai escrever. E sem o foco cá dentro, com teclado era
    // preciso percorrer a página toda para chegar ao painel que se abriu.
    campo.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") fechar();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [aberto]);

  return (
    <>
      {aberto ? (
        <div
          id="chat-dock"
          role="dialog"
          aria-label="Perguntar sobre as tuas contas"
          className="fixed inset-x-3 bottom-24 z-40 flex max-h-[70dvh] flex-col overflow-hidden rounded-2xl border border-hair bg-panel shadow-glow sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-[26rem]"
        >
          <div className="flex items-start justify-between gap-3 border-b border-hair px-4 py-3">
            <div className="min-w-0">
              <p className="eyebrow">Pergunta o que quiseres</p>
              <p className="mt-0.5 text-[0.6875rem] leading-snug text-fg-faint">
                Vê as tuas contas todas: despesas, saldos, património, dívidas,
                em todos os ambientes a que tens acesso. Os números são os que a
                app calculou; aqui só se explicam. A conversa não fica guardada.
              </p>
            </div>
            <button
              type="button"
              onClick={fechar}
              className="btn-ghost shrink-0 px-2 text-xs"
            >
              Fechar
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
            {mensagens.length === 0 ? (
              <ul className="flex flex-wrap gap-1.5">
                {SUGESTOES.map((s) => (
                  <li key={s}>
                    <button
                      type="button"
                      onClick={() => {
                        if (campo.current) {
                          campo.current.value = s;
                          campo.current.focus();
                        }
                      }}
                      className="rounded-full border border-hair px-2.5 py-1 text-xs text-fg-muted transition hover:border-fg/30 hover:text-fg"
                    >
                      {s}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <ul className="space-y-2.5">
                {mensagens.map((m, i) => (
                  <li
                    key={`${i}-${m.content.slice(0, 24)}`}
                    className={
                      m.role === "user"
                        ? "ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-panel2 px-3 py-2 text-sm text-fg"
                        : "mr-auto max-w-[92%] rounded-2xl rounded-bl-sm border border-hair px-3 py-2 text-sm leading-relaxed text-fg-muted"
                    }
                  >
                    <Texto>{m.content}</Texto>
                  </li>
                ))}
                {/* Enquanto a resposta não chega, a última mensagem é a
                    pergunta — e sem isto o painel parecia ter-se esquecido. */}
                {porResponder && !state.error ? (
                  <li className="mr-auto text-xs text-fg-faint">A pensar…</li>
                ) : null}
              </ul>
            )}
            <div ref={fundo} />
          </div>

          <form action={enviar} className="border-t border-hair px-4 py-3">
            {/* A conversa anterior sobe outra vez em cada pergunta: é o que faz
                a resposta seguinte saber do que se estava a falar, e é o preço
                de não haver tabela nenhuma. */}
            <input type="hidden" name="historico" value={JSON.stringify(mensagens)} />
            {/* Onde a pessoa está, para se poder falar do que ela vê. */}
            <input type="hidden" name="pagina" value={pathname ?? ""} />
            <label className="sr-only" htmlFor="chat-dock-pergunta">
              A tua pergunta
            </label>
            <div className="flex items-end gap-2">
              <textarea
                ref={campo}
                id="chat-dock-pergunta"
                name="pergunta"
                rows={1}
                maxLength={2000}
                required
                placeholder="Pergunta o que quiseres."
                className="input min-h-[2.25rem] resize-y py-1.5 text-sm"
              />
              <Enviar />
            </div>
            {state.error ? (
              <p role="alert" className="mt-2 text-xs text-debt">{state.error}</p>
            ) : null}
          </form>
        </div>
      ) : null}
    </>
  );
}
