import Link from "next/link";
import { requireUser } from "@/lib/session";
import { CreateSpaceForm } from "@/components/CreateSpaceForm";
import { Cabecalho } from "@/components/ui/Cabecalho";

export const metadata = { title: "Novo ambiente · Rachar" };
export const dynamic = "force-dynamic";

export default async function NovoAmbientePage() {
  await requireUser();

  return (
    <div className="estreito space-y-6">
      <Cabecalho
        voltar={
          <Link href="/ambiente" className="inline-flex min-h-[2.5rem] items-center hover:text-fg">
            ← Ambiente
          </Link>
        }
        titulo="Novo ambiente"
        frase="Contas à parte das outras, com as suas pessoas e o seu saldo."
      />
      <CreateSpaceForm />
    </div>
  );
}
