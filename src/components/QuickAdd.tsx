import Link from "next/link";
import { Icone } from "./ui/Icones";

/**
 * Adicionar uma despesa, no meio da barra de baixo.
 *
 * Era um botão redondo a flutuar por cima do conteúdo, e tapava valores na
 * Análise e campos nos Acertos. Havia uma lista de páginas onde se escondia,
 * que crescia cada vez que alguém dava por mais uma. Dentro da barra não há o
 * que tapar, está sempre no mesmo sítio, e a lista deixou de existir.
 *
 * O nome está escrito por baixo porque o sinal sozinho, no Património, lia-se
 * como "acrescentar um bem".
 */
export function QuickAdd() {
  return (
    <Link
      href="/despesas/nova"
      prefetch={false}
      className="flex min-w-0 flex-1 flex-col items-center gap-0.5 pb-1.5 pt-1.5 text-fg"
      aria-label="Nova despesa"
    >
      <span className="grid h-[min(2rem,32px)] w-[min(3rem,13vw)] place-items-center rounded-full bg-marca text-white transition-transform active:scale-95">
        <Icone nome="mais" tamanho={22} />
      </span>
      <span aria-hidden className="text-[min(0.6875rem,3.1vw)]">Despesa</span>
    </Link>
  );
}
