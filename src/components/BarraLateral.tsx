"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { SECTIONS, isPageActive, isSectionActive, moreLinks } from "@/lib/nav";
import { BrandMark } from "./BrandMark";
import { PrivacyToggle } from "./PrivacyToggle";
import { ThemeToggle } from "./ThemeToggle";
import { Icone, ICONE_DA_SECCAO } from "./ui/Icones";
import { abrirConversa } from "./conversa-evento";
import { AbrirProcura } from "./Procura";

/**
 * A navegação do computador: tudo à vista, à esquerda.
 *
 * O conteúdo ocupava 768 px ao meio de um ecrã de 1440 e a navegação estava em
 * dois andares por cima dele: secções numa linha, páginas da secção noutra.
 * Ao lado, as duas cabem ao mesmo tempo, a altura toda fica para o conteúdo, e
 * deixa de ser preciso entrar numa secção para saber o que ela tem.
 *
 * É o mesmo mapa do telemóvel: as mesmas quatro secções, pela mesma ordem e com
 * os mesmos ícones. Só se abrem as páginas da secção onde se está.
 */
export function BarraLateral({
  seletor,
  userName,
  isAdmin,
  isSubmitter,
  unreadMessages,
  pendingApprovals,
  temConversa,
}: {
  /** O seletor de ambiente, que é desenhado no servidor com a lista deles. */
  seletor: React.ReactNode;
  userName: string;
  isAdmin: boolean;
  isSubmitter: boolean;
  unreadMessages: number;
  pendingApprovals: number;
  temConversa: boolean;
}) {
  const pathname = usePathname();
  const seccoes = isSubmitter ? [] : SECTIONS;
  const mais = isSubmitter ? [] : moreLinks({ isAdmin });

  return (
    <aside
      aria-label="Navegação"
      className="fixed inset-y-0 left-0 z-20 hidden w-60 flex-col overflow-y-auto border-r border-hair2 bg-panel/60 px-3 pb-4 pt-5 lg:flex"
    >
      <Link
        href={isSubmitter ? "/despesas" : "/dashboard"}
        className="flex items-center gap-2 px-3 font-display text-lg font-semibold tracking-tight"
      >
        <BrandMark className="h-5 w-5" />
        Rachar
      </Link>

      <div className="mt-4 px-1">{seletor}</div>

      <Link href="/despesas/nova" className="btn-primary mx-1 mt-4">
        <Icone nome="mais" tamanho={18} />
        Nova despesa
      </Link>

      {isSubmitter ? null : <AbrirProcura />}

      {/* Só o meio rola. Nas secções compridas, num portátil baixo, era o fundo
          que ficava fora do ecrã, com a privacidade e o tema lá dentro. */}
      <div className="-mx-3 mt-4 flex min-h-[12rem] flex-1 flex-col overflow-y-auto px-3">
      <nav aria-label="Secções" className="space-y-0.5">
        {isSubmitter ? (
          <Entrada href="/despesas" icone="movimentos" ativa>
            Despesas
          </Entrada>
        ) : null}
        {seccoes.map((s) => {
          const ativa = isSectionActive(s, pathname);
          return (
            <div key={s.href}>
              <Entrada
                href={s.href}
                icone={ICONE_DA_SECCAO[s.href]!}
                ativa={ativa}
                paginaAtual={pathname === s.href}
              >
                {s.label}
                {s.href === "/despesas" && pendingApprovals > 0 ? (
                  <Contador n={pendingApprovals} />
                ) : null}
              </Entrada>
              {ativa && s.children ? (
                <ul className="mb-2 ml-[1.35rem] mt-0.5 space-y-px border-l border-hair pl-3">
                  {s.href === "/despesas" && pendingApprovals > 0 ? (
                    <li>
                      <Pagina href="/aprovacoes" ativa={pathname === "/aprovacoes"}>
                        Por aprovar ({pendingApprovals})
                      </Pagina>
                    </li>
                  ) : null}
                  {s.children.map((c, i) => {
                    const novoGrupo = c.grupo && c.grupo !== s.children![i - 1]?.grupo;
                    return (
                      <li key={c.href}>
                        {novoGrupo ? (
                          <p className="px-3 pb-0.5 pt-2 text-xs text-fg-faint">{c.grupo}</p>
                        ) : null}
                        <Pagina href={c.href} ativa={isPageActive(s, c, pathname)}>
                          {c.label}
                        </Pagina>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </div>
          );
        })}
      </nav>

      <div className="mt-auto space-y-0.5 pt-6">
        {temConversa ? (
          <button type="button" onClick={abrirConversa} className={`${BASE} w-full ${PARADA}`}>
            <Icone nome="mensagens" tamanho={18} />
            Perguntar
          </button>
        ) : null}
        {mais.map((l) => (
          <Entrada
            key={l.href}
            href={l.href}
            icone={ICONE_DA_SECCAO[l.href] ?? "ajuda"}
            ativa={pathname === l.href || pathname.startsWith(`${l.href}/`)}
          >
            {l.label}
            {l.href === "/mensagens" && unreadMessages > 0 ? <Contador n={unreadMessages} /> : null}
          </Entrada>
        ))}
        <button
          type="button"
          onClick={() => signOut({ callbackUrl: "/login" })}
          className={`${BASE} w-full ${PARADA}`}
        >
          <Icone nome="sair" tamanho={18} />
          Sair
        </button>
      </div>
      </div>
      <div className="flex shrink-0 items-center gap-2 px-3 pt-3">
        <span className="min-w-0 flex-1 truncate text-sm text-fg-muted">{userName}</span>
        <PrivacyToggle />
        <ThemeToggle />
      </div>
    </aside>
  );
}

const BASE =
  "flex min-h-[2.5rem] items-center gap-3 rounded-inner px-3 py-2 text-sm transition-colors duration-150";
const PARADA = "text-fg-muted hover:bg-panel2 hover:text-fg";

function Entrada({
  href,
  icone,
  ativa,
  paginaAtual = ativa,
  children,
}: {
  href: string;
  icone: Parameters<typeof Icone>[0]["nome"];
  ativa: boolean;
  /** Numa secção aberta, quem diz "é esta a página" é a entrada de dentro. */
  paginaAtual?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      prefetch={false}
      aria-current={paginaAtual ? "page" : undefined}
      className={`${BASE} ${ativa ? "font-medium text-fg" : PARADA}`}
    >
      <Icone nome={icone} tamanho={18} className={ativa ? "text-marca-tinta" : ""} />
      {children}
    </Link>
  );
}

function Pagina({
  href,
  ativa,
  children,
}: {
  href: string;
  ativa: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      prefetch={false}
      aria-current={ativa ? "page" : undefined}
      className={`block rounded-inner px-3 py-1.5 text-sm transition-colors duration-150 ${
        ativa ? "bg-marca/15 font-medium text-marca-tinta" : PARADA
      }`}
    >
      {children}
    </Link>
  );
}

/** Coisas à espera de alguém. Azul: não é bom nem mau, é "há trabalho". */
export function Contador({ n }: { n: number }) {
  return (
    <span className="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-marca px-1.5 text-xs font-semibold leading-none text-white">
      {n}
    </span>
  );
}
