import Link from "next/link";
import type { Onboarding } from "@/lib/domain";
import { dismissOnboardingAction } from "@/app/(app)/actions/conta";
import { Icone } from "./ui/Icones";

/**
 * Primeiros passos, no ecrã principal.
 *
 * Só aparece enquanto houver coisas por fazer, e sai sozinho quando acabam.
 * Também se pode dispensar: quem já sabe o que anda a fazer não tem de levar
 * com um guia à frente.
 *
 * Quando só falta um passo encolhe para uma linha: a lista dos que já estão
 * feitos ocupava meio ecrã todos os dias para dizer uma coisa só.
 */
export function OnboardingCard({ onboarding }: { onboarding: Onboarding }) {
  const { steps, doneCount, total, next } = onboarding;
  if (onboarding.complete || !next) return null;

  if (total - doneCount === 1) {
    return (
      <section aria-label="Primeiros passos" className="card flex items-center gap-2 py-1.5 pl-5 pr-2">
        <p className="min-w-0 flex-1 text-sm leading-snug text-fg-muted">
          Falta um passo:{" "}
          <Link href={next.href} className="inline-block py-2.5 font-medium text-marca-tinta hover:underline">
            {next.cta}
          </Link>
        </p>
        <form action={dismissOnboardingAction}>
          <button
            type="submit"
            aria-label="Dispensar os primeiros passos"
            className="grid h-10 w-10 place-items-center rounded-full text-fg-muted transition-colors hover:bg-panel2 hover:text-fg"
          >
            <Icone nome="fechar" tamanho={16} />
          </button>
        </form>
      </section>
    );
  }

  return (
    <section className="card p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Primeiros passos</p>
          <h2 className="mt-1 font-display text-xl font-semibold tracking-tight">
            {doneCount === 0 ? "Por onde começar" : `${doneCount} de ${total} feitos`}
          </h2>
        </div>
        <form action={dismissOnboardingAction}>
          <button type="submit" className="btn-ghost -mr-3 px-3">Dispensar</button>
        </form>
      </div>

      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-panel2" aria-hidden>
        <div
          className="h-full rounded-full bg-marca"
          style={{ width: `${(doneCount / total) * 100}%` }}
        />
      </div>

      {/* No telemóvel o botão vai para baixo do texto. Ao lado, espremia a
          descrição numa coluna de meia dúzia de palavras por linha, e um passo
          que se lê mal não convida a dar passo nenhum. */}
      <ul className="mt-5 space-y-4">
        {steps.map((s) => (
          <li key={s.id} className="flex items-start gap-3">
            <span
              className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full ${
                s.done ? "bg-marca text-white" : "border border-hair"
              }`}
              aria-hidden
            >
              {s.done ? <Icone nome="certo" tamanho={12} /> : null}
            </span>
            <div className="min-w-0 flex-1 sm:flex sm:items-start sm:justify-between sm:gap-3">
              <div className="min-w-0">
                <p className={`text-sm font-medium ${s.done ? "text-fg-faint" : "text-fg"}`}>
                  {s.title}
                  {s.done ? <span className="sr-only"> (feito)</span> : null}
                </p>
                {!s.done ? (
                  <p className="mt-0.5 text-[0.8125rem] leading-snug text-fg-muted">{s.description}</p>
                ) : null}
              </div>
              {!s.done ? (
                <Link
                  href={s.href}
                  className={`mt-2 shrink-0 sm:mt-0 ${next.id === s.id ? "btn-secondary" : "btn-ghost max-sm:-ml-5"}`}
                >
                  {s.cta}
                </Link>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
