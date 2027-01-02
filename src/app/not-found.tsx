import Link from "next/link";
import { PaginaSimples } from "@/components/PaginaSimples";

export const metadata = { title: "Página não encontrada · Rachar" };

/**
 * Um 404 com saída.
 *
 * O 404 por omissão do Next não tem sequer um link de volta, e num telemóvel
 * instalado como PWA não há barra de endereço para escrever outro sítio.
 */
export default function NaoEncontrado() {
  return (
    <PaginaSimples
      titulo="Esta página não existe"
      frase="O endereço pode estar trocado, ou o que procuras foi apagado entretanto."
    >
      <div className="flex flex-wrap gap-3">
        <Link href="/dashboard" className="btn-primary">Ir para o Saldo</Link>
        <Link href="/despesas" className="btn-secondary">Ver despesas</Link>
      </div>
    </PaginaSimples>
  );
}
