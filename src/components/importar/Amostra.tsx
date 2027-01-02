import type { ColunaLida } from "./revisao";

/** As primeiras linhas do ficheiro, para dizer qual delas é o cabeçalho. */
export function AmostraDoFicheiro({
  linhas,
  cabecalho,
  aoEscolher,
}: {
  linhas: string[][];
  cabecalho: number;
  aoEscolher: (linha: number) => void;
}) {
  const largura = linhas.reduce((m, l) => Math.max(m, l.length), 0);
  return (
    <fieldset className="min-w-0">
      <legend className="label">Qual é a linha com os nomes das colunas?</legend>
      <div className="scroll-x">
        <table className="w-full min-w-[32rem] border-collapse text-left text-xs">
          <tbody>
            {linhas.map((linha, r) => (
              <tr
                key={r}
                className={`border-t border-hair2 ${r === cabecalho ? "bg-marca/15 text-fg" : "text-fg-muted"}`}
              >
                <td className="w-12">
                  <label className="flex min-h-[2.5rem] cursor-pointer items-center gap-1.5 pl-1.5 font-mono">
                    <input
                      type="radio"
                      name="headerRow"
                      value={r}
                      checked={cabecalho === r}
                      onChange={() => aoEscolher(r)}
                      className="h-4 w-4 accent-marca"
                      aria-label={`Linha ${r + 1} é o cabeçalho`}
                    />
                    {r + 1}
                  </label>
                </td>
                {Array.from({ length: largura }, (_, c) => (
                  <td key={c} className="max-w-[10rem] truncate px-2">{linha[c] ?? ""}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </fieldset>
  );
}

/** As opções de um seletor de coluna, com o nome que vem no ficheiro. */
export function opcoesDeColuna(nomes: string[]) {
  return nomes.map((nome, i) => (
    <option key={i} value={i}>
      {nome.trim() ? `${i + 1}. ${nome.trim()}` : `Coluna ${i + 1}`}
    </option>
  ));
}

export function ColunasLidas({ colunas }: { colunas: ColunaLida[] }) {
  return (
    <dl className="grid gap-x-6 text-sm sm:grid-cols-2">
      {colunas.map((c) => (
        <div key={c.campo} className="flex items-baseline justify-between gap-3 border-b border-hair2 py-2">
          <dt className="shrink-0 text-fg-muted">{c.campo}</dt>
          <dd className="min-w-0 break-words text-right text-fg">{c.coluna}</dd>
        </div>
      ))}
    </dl>
  );
}
