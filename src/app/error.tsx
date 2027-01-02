"use client";

/**
 * O que se vê quando alguma coisa rebenta dentro da app.
 *
 * Sem este ficheiro, qualquer `throw` num componente de servidor dava o ecrã de
 * erro cru do Next — que em produção é um "Application error" sem contexto e,
 * pior, sem caminho de volta. E a camada de dados atira `new Error(...)` sempre
 * que o Supabase responde mal, ou seja, uma falha de rede bastava.
 *
 * O que NÃO se mostra aqui: a mensagem do erro. Ela vem da base de dados e pode
 * trazer nomes de colunas e fragmentos de consulta. Fica o `digest`, que é o que
 * permite encontrar o erro nos registos sem expor nada.
 */

import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { PaginaSimples } from "@/components/PaginaSimples";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const router = useRouter();
  const [aRepetir, startTransition] = useTransition();

  useEffect(() => {
    console.error(error);
  }, [error]);

  // O `reset` sozinho volta a desenhar o que já falhou. Com o `refresh`, a
  // página é pedida outra vez ao servidor, que é onde quase tudo falha.
  const repetir = () =>
    startTransition(() => {
      router.refresh();
      reset();
    });

  return (
    <PaginaSimples
      titulo="Não conseguimos abrir esta página"
      frase="A falha foi nossa, não tua. O que já estava guardado continua guardado. Se estavas a gravar alguma coisa, confirma se ficou antes de repetir."
    >
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={repetir} disabled={aRepetir} className="btn-primary">
          {aRepetir ? "A tentar…" : "Tentar outra vez"}
        </button>
        <Link href="/dashboard" className="btn-secondary">Ir para o Saldo</Link>
      </div>

      {error.digest ? (
        <p className="mt-6 text-[0.8125rem] leading-relaxed text-fg-muted">
          Se continuar, escreve para{" "}
          <a href="mailto:ola@rachar.pt" className="underline underline-offset-4">ola@rachar.pt</a> com
          esta referência: <span className="font-mono">{error.digest}</span>
        </p>
      ) : null}
    </PaginaSimples>
  );
}
