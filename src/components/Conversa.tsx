import { FUSO } from "@/lib/domain";

/**
 * O fio de um pedido de ajuda: à direita quem está a ver, à esquerda o outro.
 *
 * As notas internas ocupam a largura toda e têm outra cor. Um fio onde as duas
 * camadas se parecem é um fio onde mais cedo ou mais tarde alguém copia a nota
 * interna para a resposta. Quem decide se elas chegam aqui é a leitura de cada
 * página, e não este componente.
 */
export function Conversa({
  mensagens,
  eu,
  outro,
}: {
  mensagens: { id: string; authorId: string; body: string; createdAt: string; internal?: boolean }[];
  eu: string;
  /** Como se chama o outro lado. */
  outro: string;
}) {
  return (
    <ol className="space-y-3">
      {mensagens.map((m) => {
        const meu = m.authorId === eu;
        return (
          <li
            key={m.id}
            className={
              m.internal
                ? "rounded-2xl border border-warn/40 bg-warn/10 px-4 py-3"
                : `w-fit max-w-[92%] rounded-2xl px-4 py-3 sm:max-w-[80%] ${
                    meu ? "ml-auto bg-marca/15" : "bg-panel2"
                  }`
            }
          >
            <p className="mb-1 flex flex-wrap items-center gap-x-2 text-[0.8125rem] text-fg-muted">
              <span className={`font-medium ${m.internal ? "text-warn" : "text-fg"}`}>
                {m.internal ? "Nota interna, só para a equipa" : meu ? "Tu" : outro}
              </span>
              <time dateTime={m.createdAt}>
                {new Date(m.createdAt).toLocaleString("pt-PT", {
                  timeZone: FUSO,
                  day: "numeric",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </time>
            </p>
            {/* `whitespace-pre-wrap` para os parágrafos de quem escreveu se
                manterem. Não há HTML aqui: é texto e é desenhado como texto. */}
            <p className="whitespace-pre-wrap break-words text-[0.9375rem] leading-relaxed text-fg">{m.body}</p>
          </li>
        );
      })}
    </ol>
  );
}
