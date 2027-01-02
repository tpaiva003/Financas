import Link from "next/link";
import { PaginaSimples } from "@/components/PaginaSimples";
import { NewPasswordForm } from "@/components/NewPasswordForm";

// `noindex`: cada URL destas carrega um token de uso único — não é para
// aparecer em lado nenhum, nem sequer como "página encontrada".
export const metadata = {
  title: "Nova palavra-chave · Rachar",
  robots: { index: false, follow: false },
};

export default function NovaPalavraChavePage({ params }: { params: { token: string } }) {
  return (
    <PaginaSimples
      titulo="Nova palavra-chave"
      frase="Escolhe a palavra-chave com que vais entrar a partir de agora."
    >
      <NewPasswordForm token={params.token} />
      <p className="mt-5 text-sm leading-relaxed text-fg-muted">
        A ligação do email só serve uma vez. Se já a usaste ou expirou,{" "}
        <Link href="/recuperar" className="text-marca-tinta underline-offset-4 hover:underline">
          pede outra
        </Link>
        .
      </p>
    </PaginaSimples>
  );
}
