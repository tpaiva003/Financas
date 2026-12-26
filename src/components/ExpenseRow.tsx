import Link from "next/link";
import { ehEntrada, formatCents, palavrasDoMontante, type Expense } from "@/lib/domain";

function splitLabel(e: Expense): string {
  switch (e.split.type) {
    case "EQUAL":
      return "50/50";
    case "PERCENT": {
      const vals = Object.values(e.split.weights ?? {});
      return vals.length ? vals.map((v) => `${v}%`).join("/") : "%";
    }
    case "SHARES":
      return "quotas";
    case "FIXED":
      return "fixo";
    default:
      return "";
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
}: {
  expense: Expense;
  categoryName: string;
  /** Ícone guardado na categoria. Ganha à lista fixa. */
  categoryIcon?: string | null;
  payerName: string;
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
  const date = new Date(expense.transactionDate).toLocaleDateString("pt-PT", {
    day: "2-digit",
    month: "short",
  });
  const emoji =
    categoryIcon || (expense.categoryId ? (CATEGORY_EMOJI[expense.categoryId] ?? "•") : "•");

  return (
    <li>
      <Link
        href={`/despesas/${expense.id}/editar`}
        // Sem prefetch: uma lista de 300 despesas disparava 300 renders de
        // fundo do formulário de edição.
        prefetch={false}
        className="row group hover:border-hair apertado:flex-wrap"
      >
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-hair bg-panel2/50 text-base">
          {emoji}
        </span>

        {/* Com a letra muito aumentada, o nome da despesa ficava em quatro
            letras e reticências: passa para uma linha só dele, inteiro. */}
        <div className="min-w-0 flex-1 apertado:order-last apertado:basis-full">
          <div className="flex items-center gap-2 apertado:flex-wrap">
            <p className="truncate apertado:whitespace-normal text-[0.9375rem] font-medium text-fg">{expense.description}</p>
            {entrada ? (
              <span className="chip shrink-0 border-credit/30 text-credit">{palavras.substantivo}</span>
            ) : null}
            {expense.kind === "personal" ? <span className="chip shrink-0">Pessoal</span> : null}
            {expense.status === "pending" ? (
              <span className="chip shrink-0 border-debt/30 text-debt">Pendente</span>
            ) : null}
            {expense.approvalStatus === "pending" ? (
              <span className="chip shrink-0 border-debt/30 text-debt">Por aprovar</span>
            ) : null}
            {expense.approvalStatus === "rejected" ? (
              <span className="chip shrink-0 border-hair text-fg-faint">Rejeitada</span>
            ) : null}
            {expense.receiptPath ? (
              <span className="shrink-0 text-fg-faint" title="Tem recibo" aria-label="Tem recibo">📎</span>
            ) : null}
          </div>
          <p className="mt-0.5 truncate apertado:whitespace-normal font-mono text-[0.6875rem] uppercase tracking-[0.04em] text-fg-faint">
            {date} · {categoryName} · {payerName}
            {expense.kind === "shared" ? ` · ${splitLabel(expense)}` : ""}
          </p>
        </div>

        <div
          className={`shrink-0 font-mono text-[0.9375rem] tnum ${entrada ? "text-credit" : "text-fg"}`}
        >
          <span className="dinheiro">{formatCents(expense.amountCents, expense.currency)}</span>
        </div>
        <span className="ml-1 shrink-0 text-fg-faint opacity-0 transition group-hover:opacity-100" aria-hidden>
          ›
        </span>
      </Link>
    </li>
  );
}
