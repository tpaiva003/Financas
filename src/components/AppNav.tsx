"use client";

import Link from "next/link";
import { signOut } from "next-auth/react";
import { moreLinks } from "@/lib/nav";
import { quantos } from "@/lib/texto";
import { usePainelSuspenso } from "./usePainelSuspenso";
import { abrirProcura } from "./Procura";
import { ThemeToggle } from "./ThemeToggle";
import { Icone } from "./ui/Icones";

/**
 * O que não é secção nenhuma, no cabeçalho do telemóvel e do tablet.
 *
 * As quatro secções estavam aqui também, entre o telemóvel e o computador, e a
 * 640 px ficavam por cima do nome da app. Até haver largura para a barra
 * lateral, quem navega é a barra de baixo; aqui fica só o "Mais", com o que é
 * ocasional (ambiente, ajuda) ou administrativo.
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
