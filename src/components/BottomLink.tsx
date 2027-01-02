"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { sectionOf } from "@/lib/nav";

/**
 * Um separador da barra de baixo (telemóvel).
 *
 * Passa a saber-se qual está ativo. Não é enfeite: a barra tinha cinco ícones
 * todos iguais e, a meio de uma navegação, não havia forma de dizer onde se
 * estava sem ler o título da página.
 *
 * A regra de "ativo" é a mesma do topo (`sectionOf`), para os dois menus
 * concordarem: quem está em "Importar" vê a secção Movimentos acesa nos dois
 * sítios, e não uma coisa em cima e outra em baixo.
 */
export function BottomLink({
  href,
  label,
  icon,
}: {
  href: string;
  label: string;
  icon: React.ReactNode;
}) {
  const pathname = usePathname();
  const section = sectionOf(pathname);
  const active = section
    ? section.href === href
    : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <Link
      href={href}
      // Sem prefetch: cinco ligações sempre à vista disparavam cinco renders
      // completos do servidor por página aberta, só por estarem no viewport.
      // Com os loading.tsx no sítio certo, o toque responde na mesma.
      prefetch={false}
      aria-current={active ? "page" : undefined}
      className={`relative flex min-w-0 flex-1 flex-col items-center gap-0.5 pb-1.5 pt-2 transition-colors duration-200 ${
        active ? "text-marca-tinta" : "text-fg-muted hover:text-fg"
      }`}
    >
      {/* O ativo leva cor e fundo no ícone: um sinal de forma além do de cor,
          para quem não distingue bem os tons. */}
      <span
        aria-hidden
        className={`grid h-[min(1.75rem,28px)] w-[min(3rem,13vw)] place-items-center rounded-full transition-colors duration-200 ${
          active ? "bg-marca/20" : ""
        }`}
      >
        {icon}
      </span>
      <span className={`text-[min(0.6875rem,3.1vw)] ${active ? "font-medium" : ""}`}>{label}</span>
    </Link>
  );
}
