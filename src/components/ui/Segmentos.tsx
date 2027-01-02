import Link from "next/link";

/**
 * Escolher uma de poucas opções que mudam o que a página mostra.
 *
 * São ligações e não botões: a escolha vive no endereço, e por isso sobrevive
 * ao voltar atrás e pode ser enviada a alguém.
 */
export function Segmentos({
  rotulo,
  opcoes,
  atual,
  className = "",
}: {
  /** O que se está a escolher, para quem usa leitor de ecrã. */
  rotulo: string;
  opcoes: { id: string; label: React.ReactNode; href: string }[];
  atual: string;
  className?: string;
}) {
  return (
    <nav
      aria-label={rotulo}
      className={`scroll-x inline-flex max-w-full items-center gap-1 text-sm ${className}`}
    >
      {opcoes.map((o) => (
        <Link
          key={o.id}
          href={o.href}
          scroll={false}
          aria-current={o.id === atual ? "true" : undefined}
          className={`pastilha ${o.id === atual ? "pastilha-ativa" : ""}`}
        >
          {o.label}
        </Link>
      ))}
    </nav>
  );
}
