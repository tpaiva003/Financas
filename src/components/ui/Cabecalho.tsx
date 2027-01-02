/**
 * O topo de uma página: o nome dela, uma frase e o que se pode fazer.
 *
 * **A frase diz o que se vê aqui, ou a conclusão.** Não é uma descrição da
 * funcionalidade. Quem abre a página há de perceber pela primeira linha se está
 * no sítio certo.
 *
 * **Uma ação principal, no máximo.** As outras vão como secundárias ou num menu.
 * O nome do ambiente não se repete aqui: está sempre à vista no seletor.
 */
export function Cabecalho({
  titulo,
  frase,
  acoes,
  voltar,
}: {
  titulo: React.ReactNode;
  frase?: React.ReactNode;
  acoes?: React.ReactNode;
  /** Uma ligação de regresso, por cima do título. */
  voltar?: React.ReactNode;
}) {
  return (
    <header>
      {voltar ? <div className="mb-2 text-sm text-fg-muted">{voltar}</div> : null}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-[16rem]">
          <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">{titulo}</h1>
          {frase ? <p className="mt-1 max-w-[60ch] text-sm leading-relaxed text-fg-muted">{frase}</p> : null}
        </div>
        {acoes ? <div className="flex flex-wrap items-center gap-2">{acoes}</div> : null}
      </div>
    </header>
  );
}
