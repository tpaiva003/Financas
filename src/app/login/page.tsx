import Link from "next/link";
import { LoginForm } from "@/components/LoginForm";
import { FilaDeEspera } from "@/components/FilaDeEspera";
import { PaginaSimples, Recado } from "@/components/PaginaSimples";

export const metadata = { title: "Entrar · Rachar" };

const LIGACAO = "text-marca-tinta underline-offset-4 hover:underline";

export default function LoginPage({
  searchParams,
}: {
  searchParams: {
    callbackUrl?: string;
    error?: string;
    cheio?: string;
    convite?: string;
    recuperada?: string;
  };
}) {
  // A porta fechada do registo: houve vaga a menos, não erro a mais. Quem cai
  // aqui vinha registar-se e encontrou o tecto do dia — a resposta útil não é
  // "tenta amanhã", é guardar o email e avisar quando for a vez.
  if (searchParams.cheio === "1") {
    return (
      <PaginaSimples
        titulo="Por hoje não há mais vagas"
        frase="Abrimos poucas contas por dia. Deixa o teu email e avisamos-te quando for a tua vez."
      >
        <FilaDeEspera source="registo-cheio" />
        <p className="mt-6 text-sm text-fg-muted">
          Já tens conta? <Link href="/login" className={LIGACAO}>Entra por aqui</Link>
        </p>
      </PaginaSimples>
    );
  }

  return (
    <PaginaSimples titulo="Entrar">
      {searchParams.convite === "aceite" ? (
        <div className="mb-4">
          <Recado>
            Conta criada. Entra com o email do convite e a palavra-chave que escolheste.
          </Recado>
        </div>
      ) : null}
      {searchParams.recuperada === "1" ? (
        <div className="mb-4">
          <Recado>Palavra-chave nova guardada. Já podes entrar com ela.</Recado>
        </div>
      ) : null}

      <LoginForm
        callbackUrl={searchParams.callbackUrl ?? "/dashboard"}
        erroInicial={searchParams.error}
      />

      <div className="mt-6 border-t border-hair2 pt-5 text-sm leading-relaxed text-fg-muted">
        <h2 className="font-medium text-fg">É a primeira vez?</h2>
        <p className="mt-1">
          Abre o email de convite e carrega no botão que lá vem: é aí que escolhes
          a palavra-chave. Se já não tens o email,{" "}
          <Link href="/recuperar" className={LIGACAO}>pede uma ligação nova</Link>.
        </p>
        <p className="mt-2">
          Não tens convite? <Link href="/#acesso" className={LIGACAO}>Pede acesso</Link>
        </p>
      </div>
    </PaginaSimples>
  );
}
