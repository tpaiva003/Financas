import Link from "next/link";
import { redirect } from "next/navigation";
import { getSpaceContext } from "@/lib/space";
import { BrokerImport } from "@/components/BrokerImport";
import { Cabecalho } from "@/components/ui/Cabecalho";

export const metadata = { title: "Importar da corretora · Rachar" };
export const dynamic = "force-dynamic";

export default async function ImportarCarteiraPage() {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") redirect("/despesas");

  return (
    <div className="max-w-3xl space-y-6">
      <Cabecalho
        // O caminho de volta, porque esta página não tem separador: sem ele, o
        // regresso ficava no botão do browser, que numa PWA pode não existir.
        voltar={
          <Link href="/patrimonio/ativos" className="inline-flex min-h-[2.5rem] items-center gap-1.5 hover:text-fg">
            <span aria-hidden>←</span>
            Ativos
          </Link>
        }
        titulo="Importar da corretora"
        frase="Traz as tuas compras e posições de uma vez, em vez de as escreveres uma a uma."
      />

      <BrokerImport />
    </div>
  );
}
