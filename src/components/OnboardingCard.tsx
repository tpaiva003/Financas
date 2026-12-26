import Link from "next/link";
import type { Onboarding } from "@/lib/domain";
import { dismissOnboardingAction } from "@/app/(app)/actions/conta";

/**
 * Primeiros passos, no ecrã principal.
 *
 * Só aparece enquanto houver coisas por fazer, e sai sozinho quando acabam.
 * Também se pode dispensar: quem já sabe o que anda a fazer não tem de levar
 * com um guia à frente.
 */
export function OnboardingCard({ onboarding }: { onboarding: Onboarding }) {
  if (onboarding.complete) return null;
  const { steps, doneCount, total, next } = onboarding;

  return (
    <section className="card p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Primeiros passos</p>
          <h2 className="mt-1.5 font-display text-xl font-semibold tracking-tight">
            {doneCount === 0
              ? "Vamos pôr isto a andar"
              : `${doneCount} de ${total} feitos`}
          </h2>
        </div>
        <form action={dismissOnboardingAction}>
          <button type="submit" className="btn-ghost text-xs">Dispensar</button>
        </form>
      </div>

      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-panel2">
        <div
          className="h-full rounded-full bg-credit transition-all"
          style={{ width: `${(doneCount / total) * 100}%` }}
        />
      </div>

      {/* No telemóvel o botão vai para baixo do texto. Ao lado, espremia a
          descrição numa coluna de meia dúzia de palavras por linha, e um passo
          que se lê mal não convida a dar passo nenhum. */}
      <ul className="mt-4 space-y-4">
        {steps.map((s) => (
          <li key={s.id} className="flex items-start gap-3">
            <span
              className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[0.6875rem] ${
                s.done ? "bg-credit text-bg" : "border border-hair text-fg-faint"
              }`}
              aria-hidden
            >
              {s.done ? "✓" : ""}
            </span>
            <div className="min-w-0 flex-1 sm:flex sm:items-start sm:justify-between sm:gap-3">
              <div className="min-w-0">
                <p className={`text-sm font-medium ${s.done ? "text-fg-faint line-through" : "text-fg"}`}>
                  {s.title}
                </p>
                {!s.done ? (
                  <p className="mt-0.5 text-xs text-fg-muted">{s.description}</p>
                ) : null}
              </div>
              {!s.done ? (
                <Link
                  href={s.href}
                  className={`mt-2 inline-block shrink-0 text-xs sm:mt-0 ${
                    next?.id === s.id ? "btn-secondary" : "btn-ghost"
                  }`}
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
