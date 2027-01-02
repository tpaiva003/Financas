import { Icone } from "./Icones";

/**
 * A explicação comprida, à distância de um toque.
 *
 * As contas desta app têm de ser explicáveis, e estavam explicadas por cima dos
 * números: quatro linhas de texto antes do valor que se vinha ver, todos os
 * dias. A explicação continua cá, inteira, para quem a procura.
 *
 * **O que não vai para aqui:** um aviso de que o número está errado, incompleto
 * ou à espera de alguma coisa. Isso tem de se ver sem carregar em nada.
 */
export function ComoSeCalcula({
  titulo = "Como se calcula",
  children,
  className = "",
}: {
  titulo?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <details className={`group/como ${className}`}>
      <summary className="inline-flex min-h-[2.25rem] cursor-pointer list-none items-center gap-1 text-[0.8125rem] text-fg-muted transition-colors hover:text-fg">
        <Icone
          nome="seta"
          tamanho={14}
          className="shrink-0 transition-transform duration-150 group-open/como:rotate-90"
        />
        {titulo}
      </summary>
      <div className="max-w-[65ch] space-y-2 pb-1 pt-1 text-[0.8125rem] leading-relaxed text-fg-muted">
        {children}
      </div>
    </details>
  );
}
