import { Icone, type NomeDeIcone } from "./Icones";

/**
 * Uma página ainda sem nada: diz o que vai aparecer ali e como se começa.
 *
 * "Não há nada" é verdade e não ajuda ninguém. O vazio é muitas vezes o
 * primeiro ecrã que alguém vê de uma funcionalidade.
 */
export function Vazio({
  icone,
  titulo,
  children,
  acao,
  className = "",
}: {
  icone?: NomeDeIcone;
  titulo: string;
  children?: React.ReactNode;
  acao?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`card flex flex-col items-center px-6 py-10 text-center ${className}`}>
      {icone ? (
        <span className="mb-4 grid h-12 w-12 place-items-center rounded-full bg-marca/15 text-marca-tinta">
          <Icone nome={icone} tamanho={22} />
        </span>
      ) : null}
      <p className="font-display text-lg font-semibold tracking-tight text-fg">{titulo}</p>
      {children ? (
        <div className="mt-1.5 max-w-[46ch] text-sm leading-relaxed text-fg-muted">{children}</div>
      ) : null}
      {acao ? <div className="mt-5 flex flex-wrap justify-center gap-2">{acao}</div> : null}
    </div>
  );
}
