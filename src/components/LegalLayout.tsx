import Link from "next/link";
import { Empresa } from "@/components/Empresa";
import { BrandMark } from "@/components/BrandMark";

/**
 * Moldura das páginas legais (privacidade, termos).
 *
 * São públicas de propósito: a Google exige que estejam acessíveis sem sessão
 * para aprovar o ecrã de consentimento do SSO, e faz sentido que quem está a
 * decidir se cria conta as possa ler antes de a criar.
 */
export function LegalLayout({
  title,
  updated,
  intro,
  children,
}: {
  title: string;
  updated: string;
  intro: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-[100svh]">
      <header className="border-b border-hair">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-4">
          <Link href="/" className="flex min-h-10 items-center gap-2">
            <BrandMark />
            <span className="font-display text-[0.9375rem] font-semibold tracking-tight">Rachar</span>
            <span className="hidden text-[0.8125rem] text-fg-faint sm:inline">
              Contas à moda do Porto
            </span>
          </Link>
          <Link href="/login" className="btn-secondary">Entrar</Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-6 py-8 sm:py-12">
        <p className="eyebrow">Atualizado a {updated}</p>
        <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
        <p className="mt-4 text-[0.9375rem] leading-relaxed text-fg-muted">{intro}</p>
        <div className="mt-10 space-y-9">{children}</div>
      </main>

      <footer className="border-t border-hair">
        <Empresa className="mx-auto max-w-3xl px-6 pt-5" />
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-x-5 px-6 pb-4 pt-1 text-[0.8125rem] text-fg-faint">
          <Link href="/" className="inline-flex min-h-10 items-center hover:text-fg-muted">Início</Link>
          <Link href="/privacidade" className="inline-flex min-h-10 items-center hover:text-fg-muted">Privacidade</Link>
          <Link href="/termos" className="inline-flex min-h-10 items-center hover:text-fg-muted">Termos</Link>
          <a href="mailto:ola@rachar.pt" className="inline-flex min-h-10 items-center hover:text-fg-muted">ola@rachar.pt</a>
        </div>
      </footer>
    </div>
  );
}

export function LegalSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h2 className="font-display text-xl font-semibold tracking-tight">{title}</h2>
      <div className="mt-3 space-y-3 text-[0.9375rem] leading-relaxed text-fg-muted [&_li]:ml-5 [&_li]:list-disc [&_strong]:text-fg [&_ul]:space-y-2">
        {children}
      </div>
    </section>
  );
}
