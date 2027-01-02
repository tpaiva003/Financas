import Link from "next/link";
import { EMPRESA } from "@/components/Empresa";
import { BrandMark } from "@/components/BrandMark";

/**
 * A moldura das páginas de porta: entrar, recuperar, aceitar um convite, erro
 * e página que não existe.
 *
 * Uma coluna estreita e uma tarefa só. As páginas legais têm a moldura delas
 * (`LegalLayout`), com data de atualização, que aqui não queria dizer nada.
 *
 * Sem `async` nem dados, porque o `error.tsx` é um componente de cliente e
 * também a usa.
 */
export function PaginaSimples({
  titulo,
  frase,
  children,
}: {
  titulo: string;
  frase?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-[100svh] flex-col">
      <header className="px-6 py-4 sm:px-10">
        <Link href="/" className="inline-flex min-h-10 items-center gap-2">
          <BrandMark />
          <span className="font-display text-[0.9375rem] font-semibold tracking-tight">Rachar</span>
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-6 pb-8 pt-6 sm:justify-center sm:pb-20 sm:pt-0">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-balance">{titulo}</h1>
        {frase ? (
          <p className="mt-2 text-[0.9375rem] leading-relaxed text-fg-muted text-pretty">{frase}</p>
        ) : null}
        <div className="mt-6">{children}</div>
      </main>

      <footer className="px-6 pb-4 text-[0.8125rem] text-fg-faint sm:px-10">
        <p>
          Rachar, da{" "}
          <Link href="/termos" className="underline underline-offset-4 hover:text-fg-muted">
            {EMPRESA}
          </Link>
        </p>
        <div className="flex gap-x-5">
          <Link href="/privacidade" className="inline-flex min-h-10 items-center hover:text-fg-muted">
            Privacidade
          </Link>
          <Link href="/termos" className="inline-flex min-h-10 items-center hover:text-fg-muted">
            Termos
          </Link>
        </div>
      </footer>
    </div>
  );
}

/** Mensagem de resultado. A neutra leva a cor da marca: verde é só para saldos. */
export function Recado({
  tipo = "nota",
  children,
}: {
  tipo?: "nota" | "erro";
  children: React.ReactNode;
}) {
  return (
    <p
      role={tipo === "erro" ? "alert" : "status"}
      className={`rounded-xl border px-4 py-3 text-sm leading-relaxed ${
        tipo === "erro"
          ? "border-debt/30 bg-debt/10 text-debt"
          : "border-marca-tinta/30 bg-marca/10 text-fg"
      }`}
    >
      {children}
    </p>
  );
}
