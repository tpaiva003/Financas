/**
 * Este erro é mesmo "a tabela X ainda não existe"?
 *
 * O código chega a produção antes de a migração correr, e nesse intervalo a app
 * tem de continuar como estava. Mas engolir qualquer erro escondia uma falha de
 * rede ou de permissões, por isso confirma-se a frase **e** o nome da tabela.
 *
 * São duas frases porque há duas camadas a responder: o PostgREST quando a
 * tabela não está no esquema que conhece (PGRST205), e o Postgres por baixo
 * (42P01). Lê-se o texto e não o código porque o `todasAsLinhas` só deixa
 * passar a mensagem.
 */
export function tabelaInexistente(e: unknown, tabela: string): boolean {
  const msg = e instanceof Error ? e.message : String(e ?? "");
  return (
    msg.includes(`Could not find the table 'public.${tabela}'`) ||
    new RegExp(`^relation "(public\\.)?${tabela}" does not exist`).test(msg)
  );
}

/**
 * O mesmo, para uma coluna que uma migração ainda não criou.
 *
 * PGRST204 é o PostgREST a não a conhecer; a segunda frase é a do Postgres.
 */
export function colunaInexistente(e: { message?: string } | null, coluna: string): boolean {
  const msg = e?.message ?? "";
  return (
    msg.includes(`Could not find the '${coluna}' column`) ||
    new RegExp(`^column "?([a-z_]+\\.)?${coluna}"? .*does not exist`).test(msg)
  );
}
