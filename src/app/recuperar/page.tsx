import Link from "next/link";
import { PaginaSimples } from "@/components/PaginaSimples";
import { RequestResetForm } from "@/components/RequestResetForm";

export const metadata = { title: "Recuperar acesso · Rachar" };

export default function RecuperarPage() {
  return (
    <PaginaSimples
      titulo="Recuperar acesso"
      frase="Escreve o email com que entras. Enviamos-te uma ligação para escolheres uma palavra-chave nova."
    >
      <RequestResetForm />
      <Link
        href="/login"
        className="mt-4 inline-flex min-h-10 items-center text-sm text-marca-tinta underline-offset-4 hover:underline"
      >
        Voltar a entrar
      </Link>
    </PaginaSimples>
  );
}
