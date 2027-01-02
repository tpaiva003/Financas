"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { SECTIONS, isSectionActive, moreLinks } from "@/lib/nav";
import { quantos } from "@/lib/texto";
import { usePainelSuspenso } from "./usePainelSuspenso";
import { abrirProcura } from "./Procura";
import { ThemeToggle } from "./ThemeToggle";
import { Icone } from "./ui/Icones";

/**
 * Topo da app no telemóvel e no tablet: as quatro secções (quando cabem) e um
 * menu "Mais" para o resto. No computador é a `BarraLateral` que faz isto.
 *
 * A regra é o topo não crescer com as funcionalidades. Tudo o que é ocasional
 * (acertos, ambiente) ou administrativo (mensagens, consola) fica no menu, e as
 * páginas de cada secção aparecem por dentro dela, não aqui.
 */
export function AppNav({
  userName,
  isAdmin = false,
  isSubmitter = false,
  unreadMessages = 0,
  pendingApprovals = 0,
}: {
  userName: string;
  isAdmin?: boolean;
  isSubmitter?: boolean;
  unreadMessages?: number;
  pendingApprovals?: number;
}) {
  const pathname = usePathname();
  const { aberto: open, setAberto: setOpen, caixa, botao, aoPerderFoco } = usePainelSuspenso();

  // Submitters só submetem despesas: não têm secções nem menu.
  if (isSubmitter) {
    return (
      <div className="flex items-center gap-1.5">
        <Link
          href="/despesas"
          className="rounded-full bg-panel2 px-3.5 py-1.5 text-sm text-fg"
        >
          Despesas
        </Link>
        <SignOut />
      </div>
    );
  }

  const extra = moreLinks({ isAdmin });
  const moreBadge = isAdmin ? unreadMessages : 0;

  return (
    <div className="flex items-center gap-1.5">
      {/* Aprovações pendentes: entra e sai conforme houver trabalho à espera. */}
      {pendingApprovals > 0 ? (
        <Link
          href="/aprovacoes"
          className="flex items-center gap-1.5 rounded-full border border-marca-tinta/40 bg-marca/15 px-2.5 py-1 text-xs font-medium text-marca-tinta transition hover:bg-marca/25"
          aria-label={`${quantos(pendingApprovals, "despesa")} por aprovar`}
        >
          ✓ {pendingApprovals}
        </Link>
      ) : null}

      {/* No tablet não há barra de baixo nem barra lateral: é aqui que se adiciona. */}
      <Link href="/despesas/nova" className="btn-primary hidden px-3.5 py-1.5 sm:inline-flex">
        <Icone nome="mais" tamanho={16} />
        Despesa
      </Link>

      <nav aria-label="Secções" className="mr-1 hidden items-center gap-1 sm:flex">
        {SECTIONS.map((s) => (
          <Link
            key={s.href}
            href={s.href}
            aria-current={isSectionActive(s, pathname) ? "page" : undefined}
            className={`rounded-full px-3.5 py-1.5 text-sm transition-colors ${
              isSectionActive(s, pathname) ? "bg-marca/15 font-medium text-marca-tinta" : "text-fg-muted hover:text-fg"
            }`}
          >
            {s.label}
          </Link>
        ))}
      </nav>

      {/* Mais: o que não merece um lugar fixo no topo. */}
      <div ref={caixa} className="relative" onBlur={aoPerderFoco}>
        <button
          ref={botao}
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="menu-mais"
          className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-fg-muted transition-colors hover:text-fg"
        >
          Mais
          {moreBadge > 0 ? (
            <span className="grid h-5 min-w-5 place-items-center rounded-full bg-marca px-1 text-xs font-semibold leading-none text-white">
              {moreBadge}
            </span>
          ) : null}
        </button>

        {open ? (
          <div id="menu-mais" className="menu absolute right-0 top-full z-30 mt-1.5 w-52">
            <p className="menu-head">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-panel2 font-mono text-[0.6875rem] text-fg">
                {userName.charAt(0)}
              </span>
              {userName}
            </p>
            <button
              type="button"
              className="menu-item"
              onClick={() => {
                setOpen(false);
                abrirProcura();
              }}
            >
              Procurar
              <Icone nome="procurar" tamanho={16} />
            </button>
            {extra.map((l) => (
              <Link key={l.href} href={l.href} className="menu-item" onClick={() => setOpen(false)}>
                {l.label}
                {l.href === "/mensagens" && unreadMessages > 0 ? (
                  <span className="grid h-5 min-w-5 place-items-center rounded-full bg-marca px-1 text-xs font-semibold leading-none text-white">
                    {unreadMessages}
                  </span>
                ) : null}
              </Link>
            ))}
            <div className="flex items-center justify-between gap-2 px-3 py-1 text-sm text-fg-muted">
              Tema
              <ThemeToggle />
            </div>
            {/* "Sair" separa-se por um espaço, não por um fio. */}
            <button
              type="button"
              onClick={() => signOut({ callbackUrl: "/login" })}
              className="menu-item mt-1"
            >
              Sair
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function SignOut() {
  return (
    <button
      type="button"
      onClick={() => signOut({ callbackUrl: "/login" })}
      className="rounded-full px-3 py-1.5 text-sm text-fg-muted transition-colors hover:text-fg"
    >
      Sair
    </button>
  );
}
