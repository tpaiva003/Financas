"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { isPageActive, sectionOf } from "@/lib/nav";

/**
 * Páginas de uma secção, mostradas por dentro dela.
 *
 * É isto que permite ao topo ficar com quatro entradas: "Importar" e
 * "Recorrentes" deixam de disputar espaço no menu principal e aparecem onde
 * fazem sentido, ao lado da lista de despesas.
 */
export function SectionNav() {
  const pathname = usePathname();
  const faixa = useRef<HTMLElement>(null);

  /**
   * O separador onde se está vem para dentro do ecrã.
   *
   * No Património são seis, e a 390 px cabem três: quem abria o FIRE via a
   * faixa parada no princípio, sem nada aceso, e não sabia onde estava. Mexe só
   * na faixa (e não com `scrollIntoView`, que arrastava a página também).
   */
  useEffect(() => {
    const f = faixa.current;
    const ativo = f?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!f || !ativo) return;
    const meio = ativo.offsetLeft - f.offsetLeft - (f.clientWidth - ativo.offsetWidth) / 2;
    f.scrollLeft = Math.max(0, meio);
  }, [pathname]);
  const section = sectionOf(pathname);
  const children = section?.children;
  if (!children || children.length < 2) return null;

  /**
   * Os separadores em blocos, pela ordem em que aparecem.
   *
   * Sete separadores seguidos lêem-se como uma lista de funcionalidades. Com um
   * cabeçalho pequeno à frente de cada bloco, lêem-se como duas perguntas — "o
   * que tenho" e "o que estou a decidir" — e são três de cada vez em vez de
   * sete. Onde não há `grupo` nenhum, nada muda: continua a ser uma fila só.
   */
  const blocos: { grupo: string | null; itens: typeof children }[] = [];
  for (const c of children) {
    const ultimo = blocos[blocos.length - 1];
    if (ultimo && ultimo.grupo === (c.grupo ?? null)) ultimo.itens.push(c);
    else blocos.push({ grupo: c.grupo ?? null, itens: [c] });
  }

  return (
    <nav
      ref={faixa}
      aria-label="Páginas desta secção"
      className="scroll-x faixa-esbatida flex items-center gap-1"
    >
      {blocos.map((b, i) => (
        <div key={b.grupo ?? `solto-${i}`} className="flex shrink-0 items-center gap-1">
          {b.grupo ? (
            <span
              // Cabeçalho e não separador: não se carrega nele, e por isso não
              // se parece com nada em que se possa carregar.
              className={`shrink-0 whitespace-nowrap text-[0.8125rem] text-fg-faint ${
                i > 0 ? "ml-3" : ""
              }`}
            >
              {b.grupo}
            </span>
          ) : null}
          {b.itens.map((c) => {
        const active = isPageActive(section, c, pathname);
        return (
          <Link
            key={c.href}
            href={c.href}
            // Sem prefetch, como na barra de baixo: são ligações de fundo
            // sempre visíveis, e cada prefetch era um render do servidor.
            prefetch={false}
            aria-current={active ? "page" : undefined}
            className={`pastilha ${active ? "pastilha-ativa" : ""}`}
          >
            {c.label}
          </Link>
        );
          })}
        </div>
      ))}
    </nav>
  );
}
