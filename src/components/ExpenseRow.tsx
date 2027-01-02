import Link from "next/link";
import { ehEntrada, formatCents, palavrasDoMontante, type Expense } from "@/lib/domain";
import { Avatar } from "@/components/ui/Avatar";
import { Icone } from "@/components/ui/Icones";

/** Só o que foge às partes iguais, que é o caso de quase todas as linhas. */
function divisaoDiferente(e: Expense): string | null {
  if (e.kind !== "shared") return null;
  switch (e.split.type) {
    case "PERCENT": {
      const vals = Object.values(e.split.weights ?? {});
      return vals.length ? vals.map((v) => `${v}%`).join("/") : null;
    }
    case "SHARES":
      return "por quotas";
    case "FIXED":
      return "valores fixos";
    default:
      return null;
  }
}

/**
 * Ícones das categorias por omissão. Só serve de rede de segurança: o ícone a
 * usar é o que está guardado na categoria, porque as categorias criadas em cada
 * ambiente (ex.: "Casamento") têm o seu e não cabem numa lista fixa.
 */
const CATEGORY_EMOJI: Record<string, string> = {
  supermercado: "🛒",
  restauracao: "🍽️",
  combustivel: "⛽",
  casa: "🏠",
  saude: "💊",
  lazer: "🎬",
  subscricoes: "📺",
  transportes: "🚆",
  outros: "📦",
};

export function ExpenseRow({
  expense,
  categoryName,
  categoryIcon,
  payerName,
  semData = false,
  parteCents,
  soLer = false,
}: {
  expense: Expense;
  categoryName: string;
  /** Ícone guardado na categoria. Ganha à lista fixa. */
  categoryIcon?: string | null;
  payerName: string;
  /** Nas listas agrupadas por dia, a data já está no título. */
  semData?: boolean;
  /** A parte de quem está a ver, tal como o saldo a conta. */
  parteCents?: number | null;
  /** Quem só submete não pode editar: a linha não leva a lado nenhum. */
  soLer?: boolean;
}) {
  /**
   * Dinheiro que entrou leva etiqueta, e não só uma cor.
   *
   * Um "−15,00 €" a verde no meio de despesas lê-se como um engano no sinal:
   * a cor diz que é bom, não diz o que é. A palavra diz — e é a mesma palavra
   * que o formulário usa ao gravar, para não haver dois nomes para o mesmo
   * dinheiro.
   */
  const entrada = ehEntrada(expense.amountCents);
  const palavras = palavrasDoMontante(expense.amountCents);
  const liquidada = Boolean(expense.settledAt);
  const emoji =
    categoryIcon || (expense.categoryId ? (CATEGORY_EMOJI[expense.categoryId] ?? "•") : "•");
  const temParte = parteCents !== undefined && parteCents !== null;
  const divisao = temParte ? null : divisaoDiferente(expense);

  const conteudo = (
    <>
      <span
        aria-hidden
        className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-hair bg-panel2/50 text-base"
      >
        {emoji}
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <p className="line-clamp-2 min-w-0 text-[0.9375rem] font-medium leading-snug text-fg apertado:line-clamp-none">
            {expense.description}
          </p>
          <span
            className={`shrink-0 whitespace-nowrap font-mono text-[0.9375rem] leading-snug tnum ${
              entrada ? "text-credit" : liquidada ? "text-fg-muted" : "text-fg"
            }`}
          >
            <span className="dinheiro">{formatCents(expense.amountCents, expense.currency)}</span>
          </span>
        </div>

        <div className="mt-1 flex items-start justify-between gap-3 text-[0.8125rem] text-fg-muted">
          {/* Cada pedaço traz o ponto à sua esquerda, e o primeiro de cada linha
              fica fora da caixa: ao quebrar, não sobra um ponto pendurado. */}
          <div className="min-w-0 overflow-x-clip">
            <div className="-ml-4 flex flex-wrap items-center gap-y-1">
              {semData ? null : (
                <Pedaco>
                  <span className="whitespace-nowrap">
                    {new Date(expense.transactionDate).toLocaleDateString("pt-PT", {
                      day: "numeric",
                      month: "short",
                      timeZone: "UTC",
                    })}
                  </span>
                </Pedaco>
              )}
              <Pedaco>{categoryName}</Pedaco>
              <Pedaco>
                <span className="inline-flex min-w-0 items-center gap-1">
                  <Avatar
                    id={expense.payerId}
                    nome={payerName}
                    className="h-[1.125rem] w-[1.125rem] text-[0.625rem]"
                  />
                  <span className="sr-only">{palavras.quemMoveu}: </span>
                  {payerName}
                </span>
              </Pedaco>
              {divisao ? <Pedaco>{divisao}</Pedaco> : null}
            </div>
          </div>
          {temParte ? (
            <span className="shrink-0 whitespace-nowrap">
              tua parte{" "}
              <span className="dinheiro font-mono tnum">{formatCents(parteCents, expense.currency)}</span>
            </span>
          ) : null}
        </div>

        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8125rem] text-fg-muted empty:hidden">
          {entrada ? <span className="chip border-credit/30 text-credit">{palavras.substantivo}</span> : null}
          {expense.kind === "personal" ? <span className="chip">Pessoal</span> : null}
          {expense.status === "pending" ? (
            <span className="chip border-warn/40 text-warn">Por confirmar</span>
          ) : null}
          {expense.approvalStatus === "pending" ? (
            <span className="chip border-warn/40 text-warn">Por aprovar</span>
          ) : null}
          {expense.approvalStatus === "rejected" ? <span className="chip">Rejeitada</span> : null}
          {liquidada ? (
            <span className="inline-flex items-center gap-0.5 whitespace-nowrap">
              <Icone nome="certo" tamanho={13} />
              Liquidada
            </span>
          ) : null}
          {expense.receiptPath ? (
            <span role="img" title="Tem recibo" aria-label="Tem recibo">📎</span>
          ) : null}
        </div>
      </div>
    </>
  );

  const classe = "row items-start gap-3 py-3 apertado:flex-wrap";
  return (
    <li>
      {soLer ? (
        <div className={classe}>{conteudo}</div>
      ) : (
        <Link
          href={`/despesas/${expense.id}/editar`}
          // Sem prefetch: uma lista de 300 despesas disparava 300 renders de
          // fundo do formulário de edição.
          prefetch={false}
          className={classe}
        >
          {conteudo}
        </Link>
      )}
    </li>
  );
}

function Pedaco({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex min-w-0 items-center">
      <span aria-hidden className="w-4 shrink-0 text-center">
        ·
      </span>
      <span className="min-w-0">{children}</span>
    </span>
  );
}
