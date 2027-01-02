import { undoImportBatchAction } from "@/app/(app)/actions/importacao";
import { FUSO } from "@/lib/domain";
import { quantos } from "@/lib/texto";
import { ComoSeCalcula } from "../ui/ComoSeCalcula";
import { ConfirmarAcao } from "./ConfirmarAcao";

export interface ImportacaoFeita {
  id: string;
  spaceId: string;
  /** Só quando há mais do que um ambiente. */
  ambiente: string | null;
  nome: string;
  banco: string;
  createdAt: string;
  importadas: number;
  ignoradas: number;
  /** Só quem importou pode anular. */
  minha: boolean;
}

/** Quantas se veem sem pedir mais. */
const A_VISTA = 5;

export function HistoricoDeImportacoes({ importacoes }: { importacoes: ImportacaoFeita[] }) {
  const antigas = importacoes.slice(A_VISTA);
  return (
    <section className="card p-4 sm:p-5">
      <h2 className="font-display text-lg font-semibold tracking-tight text-fg">Importações anteriores</h2>
      {importacoes.length === 0 ? (
        <p className="mt-1 text-sm text-fg-muted">
          Ainda nenhuma. Ficam aqui, e podes anular uma importação inteira se te enganares.
        </p>
      ) : (
        <Lista importacoes={importacoes.slice(0, A_VISTA)} />
      )}
      {antigas.length > 0 ? (
        <ComoSeCalcula titulo={`Ver mais ${antigas.length}`} className="[&>div]:max-w-none">
          <Lista importacoes={antigas} />
        </ComoSeCalcula>
      ) : null}
    </section>
  );
}

function Lista({ importacoes }: { importacoes: ImportacaoFeita[] }) {
  return (
    <ul className="mt-1 divide-y divide-hair2">
      {importacoes.map((b) => {
        const dia = new Date(b.createdAt).toLocaleDateString("pt-PT", { timeZone: FUSO });
        return (
          <li key={b.id} className="flex items-start justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="break-words text-sm font-medium text-fg">{b.nome}</p>
              <p className="mt-0.5 text-[0.8125rem] leading-snug text-fg-muted">
                {[
                  dia,
                  b.nome === b.banco ? null : b.banco,
                  b.ambiente,
                  quantos(b.importadas, "importada"),
                  b.ignoradas > 0 ? quantos(b.ignoradas, "ignorada") : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {b.minha ? null : (
                <p className="mt-0.5 text-[0.8125rem] text-fg-faint">Só quem importou pode anular.</p>
              )}
            </div>
            {b.minha ? (
              <ConfirmarAcao
                botao="Anular"
                rotulo={`Anular a importação ${b.nome}, de ${dia}`}
                titulo="Anular esta importação?"
                confirmar="Anular importação"
                acao={undoImportBatchAction}
                campos={{ id: b.id, spaceId: b.spaceId }}
              >
                <p>
                  {b.importadas === 1 ? "A despesa" : `As ${b.importadas} despesas`} que vieram de{" "}
                  <span className="break-words text-fg">{b.nome}</span>{" "}
                  {b.importadas === 1 ? "é eliminada" : "são eliminadas"} e o saldo volta a ser feito sem{" "}
                  {b.importadas === 1 ? "ela" : "elas"}.
                </p>
              </ConfirmarAcao>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
