"use client";

/**
 * Uma lista de bens, e por que ordem se mostra.
 *
 * Uma carteira de ações ordena-se por ganho; um imóvel, uma conta a prazo ou um
 * crédito ordenam-se por valor, por taxa ou por nome. Com meia dúzia de
 * dívidas, saber qual é a mais cara é a pergunta que se faz.
 *
 * **Ordena no cliente, e é de propósito.** A ordem à mão está gravada e é a de
 * omissão; esta é uma vista temporária sobre a mesma lista, que não mexe em
 * nada e desaparece ao recarregar. Gravá-la faria duas ordens a competir pela
 * mesma lista, e a que estava lá é de quem a arrumou.
 */

import { useState } from "react";
import { LinhaDeBem, PainelDeBem, type BemDaLista, type OpcoesDoFormulario } from "./patrimonio/LinhaDeBem";

const ORDENS = [
  { id: "manual", label: "A minha ordem" },
  { id: "valor", label: "Por valor" },
  { id: "taxa", label: "Por taxa" },
  { id: "nome", label: "Por nome" },
] as const;
type OrdemId = (typeof ORDENS)[number]["id"];

function ordenar(bens: BemDaLista[], ordem: OrdemId): BemDaLista[] {
  if (ordem === "manual") return bens;
  if (ordem === "nome") return [...bens].sort((a, b) => a.nome.localeCompare(b.nome, "pt"));
  const chave = (b: BemDaLista) => (ordem === "valor" ? b.valorCents : b.taxaPct);
  return [...bens].sort((a, b) => {
    const ka = chave(a);
    const kb = chave(b);
    // Sem taxa não é taxa zero: vai para o fim, e não para o meio dos baratos.
    if (ka === null && kb === null) return 0;
    if (ka === null) return 1;
    if (kb === null) return -1;
    return kb - ka;
  });
}

export function ListaDeBens({
  titulo,
  resumo,
  bens,
  opcoes,
}: {
  titulo: string;
  resumo: React.ReactNode;
  bens: BemDaLista[];
  opcoes: OpcoesDoFormulario;
}) {
  const [ordem, setOrdem] = useState<OrdemId>("manual");
  const [aberto, setAberto] = useState<string | null>(null);
  const visiveis = ordenar(bens, ordem);
  const iAberto = visiveis.findIndex((b) => b.id === aberto);
  const ordens = ORDENS.filter((o) => o.id !== "taxa" || bens.some((b) => b.taxaPct !== null));

  return (
    <section className="card overflow-hidden" aria-label={titulo}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 pb-3 pt-4">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-semibold tracking-tight">{titulo}</h2>
          <p className="text-[0.8125rem] text-fg-muted">{resumo}</p>
        </div>
        {/* Com um bem só não há ordem nenhuma para escolher. */}
        {bens.length > 1 ? (
          <select
            aria-label={`Ordenar ${titulo.toLowerCase()}`}
            value={ordem}
            onChange={(e) => setOrdem(e.target.value as OrdemId)}
            className="select w-auto max-w-full"
          >
            {ordens.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        ) : null}
      </div>
      <ul className="divide-y divide-hair2 border-t border-hair2">
        {visiveis.map((b) => (
          <LinhaDeBem
            key={b.id}
            bem={b}
            aoAbrir={() => setAberto(b.id)}
          />
        ))}
      </ul>
      {iAberto >= 0 ? (
        <PainelDeBem
          key={visiveis[iAberto]!.id}
          bem={visiveis[iAberto]!}
          opcoes={opcoes}
          mover={
            ordem === "manual"
              ? { primeiro: iAberto === 0, ultimo: iAberto === visiveis.length - 1 }
              : null
          }
          aoFechar={() => setAberto(null)}
        />
      ) : null}
    </section>
  );
}
