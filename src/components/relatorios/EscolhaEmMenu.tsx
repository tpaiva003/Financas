"use client";

import Link from "next/link";
import { Icone } from "../ui/Icones";
import { usePainelSuspenso } from "../usePainelSuspenso";

/**
 * Uma escolha que se faz de vez em quando: diz o que está escolhido e abre as
 * outras ao toque.
 *
 * "Comparar com" estava em pastilhas iguais às do período, e liam-se as duas
 * faixas como o mesmo controlo escrito duas vezes.
 */
export function EscolhaEmMenu({
  rotulo,
  opcoes,
  atual,
}: {
  rotulo: string;
  opcoes: { id: string; label: string; href: string }[];
  atual: string;
}) {
  const { aberto, setAberto, caixa, botao, aoPerderFoco } = usePainelSuspenso();
  return (
    <div ref={caixa} className="relative inline-block" onBlur={aoPerderFoco}>
      <button
        ref={botao}
        type="button"
        aria-expanded={aberto}
        onClick={() => setAberto((v) => !v)}
        className="-ml-2 inline-flex min-h-[2.5rem] items-center gap-1.5 rounded-full px-2 text-left text-sm text-fg-muted transition-colors hover:text-fg"
      >
        <span>
          {rotulo}: <span className="text-fg">{opcoes.find((o) => o.id === atual)?.label.toLowerCase()}</span>
        </span>
        <Icone nome="baixo" tamanho={14} className="shrink-0" />
      </button>
      {aberto ? (
        <ul className="menu absolute left-0 top-full z-30 mt-1 w-64 max-w-[80vw]">
          {opcoes.map((o) => (
            <li key={o.id}>
              <Link
                href={o.href}
                scroll={false}
                aria-current={o.id === atual ? "true" : undefined}
                onClick={() => {
                  setAberto(false);
                  // O menu desaparece com a ligação que tinha o foco.
                  botao.current?.focus();
                }}
                className={`menu-item min-h-[2.5rem] ${o.id === atual ? "text-fg" : ""}`}
              >
                {o.label}
                {o.id === atual ? <Icone nome="certo" tamanho={16} className="text-marca-tinta" /> : null}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
