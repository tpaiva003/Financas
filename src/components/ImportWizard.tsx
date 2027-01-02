"use client";

import { useState } from "react";
import Link from "next/link";
import { useFormState, useFormStatus } from "react-dom";
import { previewImportAction, type ImportPreviewState } from "@/app/(app)/actions/importacao";
import { formatCents } from "@/lib/domain";
import { IMPORT_SOURCES, type ImportPreview, type ImportUnknownSample } from "@/lib/import/types";
import { quantos } from "@/lib/texto";
import { Folha } from "@/components/ui/Folha";
import { ComoSeCalcula } from "@/components/ui/ComoSeCalcula";
import { ColunasLidas } from "./importar/Amostra";
import { BancoEmFalta } from "./importar/BancoEmFalta";
import { ColunasDoExtrato } from "./importar/ColunasDoExtrato";
import { Passos, useInicioDoPasso, type Passo } from "./importar/Passos";
import { RevisaoDoExtrato } from "./importar/RevisaoDoExtrato";
import { colunasDoExtrato, dataPt, periodo } from "./importar/revisao";
import { ZonaDeFicheiro } from "./importar/ZonaDeFicheiro";

interface Props {
  spaces: { id: string; name: string }[];
  currentSpaceId: string;
  /** O banco da última importação: o costume é repetir. */
  bancoHabitual: string;
  /** Lembretes e histórico. Saem da frente enquanto se revê. */
  children: React.ReactNode;
}

const vazio: ImportPreviewState = {};

/** Importar um extrato, do ficheiro às despesas guardadas. */
export function ImportWizard(props: Props) {
  // Recomeçar é montar de novo: não sobra nada do ficheiro anterior.
  const [vez, setVez] = useState(0);
  return <Assistente key={vez} {...props} recomecar={() => setVez((v) => v + 1)} />;
}

function Assistente({
  spaces,
  currentSpaceId,
  bancoHabitual,
  children,
  recomecar,
}: Props & { recomecar: () => void }) {
  const [leitura, lerFicheiro] = useFormState(previewImportAction, vazio);
  const [passo, setPasso] = useState<Passo>(1);
  /** O que se sabe das colunas do ficheiro. Fica, mesmo que a leitura falhe. */
  const [base, setBase] = useState<{ preview?: ImportPreview; amostra?: ImportUnknownSample }>({});
  const [formatoNovo, setFormatoNovo] = useState(true);
  // Mudou-se o ficheiro ou o banco depois de ler: o que se leu já não serve.
  const [mudou, setMudou] = useState(false);
  const [guardado, setGuardado] = useState<string | null>(null);

  const [vista, setVista] = useState(leitura);
  /** Cada ficheiro lido começa do zero; uma leitura falhada não apaga as colunas já apontadas. */
  const [vez, setVez] = useState(0);
  if (leitura !== vista) {
    setVista(leitura);
    if (leitura.preview || leitura.sample) setVez(vez + 1);
    setMudou(false);
    if (leitura.preview) {
      setBase({ preview: leitura.preview, amostra: leitura.preview.manualMapping ? base.amostra : undefined });
      // Um formato que já é de todos não se reescreve por uma correção de alguém.
      if (!leitura.preview.manualMapping) setFormatoNovo(!leitura.preview.knownTemplate);
      // Quem apontou as colunas já as confirmou.
      setPasso(leitura.preview.manualMapping ? 3 : 2);
    } else if (leitura.sample) {
      setBase({ amostra: leitura.sample });
      setFormatoNovo(true);
      setPasso(2);
    }
  }

  const topo = useInicioDoPasso(guardado ? "guardado" : passo);
  const preview = leitura.preview;
  const ate: Passo = mudou ? 1 : preview ? 3 : base.preview || base.amostra ? 2 : 1;

  if (guardado) {
    return (
      <div ref={topo} tabIndex={-1} className="scroll-mt-24 space-y-6 outline-none">
        <Passos atual={3} feito aoIr={setPasso} />
        <section className="card flex flex-col items-center px-6 py-9 text-center">
          <h2 className="font-display text-xl font-semibold tracking-tight text-fg">Está guardado</h2>
          <p role="status" className="mt-1.5 text-sm text-fg">{guardado}</p>
          <p className="mt-1 text-sm text-fg-muted">
            Se te enganaste, anula a importação inteira na lista em baixo.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link href="/despesas" className="btn-primary">Ver as despesas</Link>
            <button type="button" onClick={recomecar} className="btn-secondary">Importar outro</button>
          </div>
        </section>
        <div className="grid gap-5 lg:grid-cols-2">{children}</div>
      </div>
    );
  }

  const erro = leitura.error && !mudou ? (
    <p role="alert" className="rounded-inner border border-debt/30 bg-debt/10 px-4 py-3 text-sm text-debt">
      {leitura.error}
    </p>
  ) : null;

  return (
    <div ref={topo} tabIndex={-1} className="scroll-mt-24 space-y-6 outline-none">
      <Passos atual={passo} ate={ate} aoIr={setPasso} />

      <div className={passo === 1 ? "duas-colunas" : undefined}>
        <div className="min-w-0 space-y-3">
          <form action={lerFicheiro}>
            <div hidden={passo !== 1} onChange={() => setMudou(true)}>
              <div className="card space-y-5 p-4 sm:p-6">
                <ZonaDeFicheiro
                  id="imp-file"
                  name="file"
                  rotulo="Escolhe o extrato do banco"
                  accept=".xlsx,.xls,.csv,.txt,.tsv,.pdf"
                  formatos="Excel, CSV ou o PDF do cartão Universo."
                  seNaoCouber="Exporta do banco um período mais curto, ou em Excel ou CSV em vez de PDF."
                />

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="label" htmlFor="imp-source">Banco</label>
                    <select id="imp-source" name="source" defaultValue={bancoHabitual} className="select min-h-[2.75rem]">
                      {IMPORT_SOURCES.map((s) => (
                        <option key={s.id} value={s.id}>{s.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="label" htmlFor="imp-account">Conta ou cartão (opcional)</label>
                    <input id="imp-account" name="account" placeholder="ex.: conta ordenado" className="input min-h-[2.75rem]" />
                  </div>
                  {/* O destino é explícito: importar não mexe no ambiente ativo por acidente. */}
                  {spaces.length > 1 ? (
                    <div className="sm:col-span-2">
                      <label className="label" htmlFor="imp-space">Ambiente onde entram</label>
                      <select id="imp-space" name="spaceId" defaultValue={currentSpaceId} className="select min-h-[2.75rem]">
                        {spaces.map((s) => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </select>
                      <p className="mt-1.5 text-[0.8125rem] text-fg-muted">
                        Ao rever, podes mandar cada despesa para outro.
                      </p>
                    </div>
                  ) : (
                    <input type="hidden" name="spaceId" value={currentSpaceId} />
                  )}
                </div>

                {passo === 1 ? erro : null}

                <Ler />
              </div>
            </div>

            {passo === 2 ? (
              <Colunas
                key={vez}
                preview={base.preview}
                amostra={base.amostra}
                // Um formato por conhecer não é um erro: o título já o diz.
                erro={leitura.sample ? null : erro}
                aoContinuar={preview ? () => setPasso(3) : null}
              />
            ) : null}
          </form>

          {passo === 1 ? (
            <div>
              <ComoSeCalcula titulo="E se o extrato for de um cartão de crédito?">
                <p>
                  Traz as compras uma a uma e o pagamento do cartão como entrada. Se
                  importares também o extrato do banco, o débito do cartão e esse
                  pagamento anulam-se, e ficam só as compras.
                </p>
              </ComoSeCalcula>
              <ComoSeCalcula titulo="E se já tiver importado parte disto?">
                <p>
                  O que já está registado é reconhecido e fica de fora. Se escreveste
                  alguma despesa à mão, avisamos na linha que parece ser a mesma.
                </p>
              </ComoSeCalcula>
            </div>
          ) : null}

          {passo !== 3 ? (
            <Folha
              botao="O teu banco não é reconhecido?"
              titulo="Pedir um banco"
              classeDoBotao="btn-ghost -ml-5 min-h-[2.5rem]"
            >
              <BancoEmFalta sample={base.amostra ?? null} />
            </Folha>
          ) : null}
        </div>

        {passo === 1 ? <div className="mt-8 min-w-0 space-y-5 xl:mt-0">{children}</div> : null}
      </div>

      {/* Escondida e não desmontada: voltar atrás não perde o que se escolheu. */}
      {preview ? (
        <div hidden={passo !== 3}>
          <RevisaoDoExtrato key={vez} preview={preview} podeEnsinar={formatoNovo} aoGuardar={setGuardado} />
        </div>
      ) : null}
    </div>
  );
}

/**
 * O que se percebeu do ficheiro, para confirmar antes de ver linha a linha.
 *
 * Uma coluna trocada não dá erro nenhum: dá oitenta despesas com o valor do
 * saldo. Três linhas lidas chegam para se ver.
 */
function Colunas({
  preview,
  amostra,
  erro,
  aoContinuar,
}: {
  preview?: ImportPreview;
  amostra?: ImportUnknownSample;
  erro: React.ReactNode;
  aoContinuar: (() => void) | null;
}) {
  const [aCorrigir, setACorrigir] = useState(!preview);
  const inicio = useInicioDoPasso<HTMLElement>(aCorrigir);

  if (!preview) {
    return (
      <section className="card max-w-3xl space-y-5 p-4 sm:p-6">
        <div>
          <h2 className="font-display text-xl font-semibold tracking-tight text-fg">Que colunas são estas?</h2>
          <p className="mt-1 break-words text-sm text-fg-muted">
            Ainda não conhecemos o formato de {amostra?.fileName}. Aponta as colunas uma
            vez e fica aprendido.
          </p>
        </div>
        {erro}
        {amostra ? <ColunasDoExtrato linhas={amostra.rows} /> : null}
      </section>
    );
  }

  const datas = periodo(preview.rows);
  const entradas = preview.rows.filter((r) => r.amountCents < 0).length;
  const gastos = preview.rows.length - entradas;
  const linhaDosNomes = preview.mapping?.headerRow;
  const podeCorrigir = Boolean(amostra) || preview.header.length > 0;

  return (
    <section ref={inicio} tabIndex={-1} className="scroll-mt-24 outline-none card max-w-3xl space-y-5 p-4 sm:p-6">
      <div>
        <h2 className="font-display text-xl font-semibold tracking-tight text-fg">
          {`Lemos ${quantos(gastos, "gasto")} e ${quantos(entradas, "entrada")}`}
        </h2>
        <p className="mt-1 break-words text-sm text-fg-muted">
          {datas ? `De ${dataPt(datas.de)} a ${dataPt(datas.ate)}, em ` : ""}
          {preview.fileName}. Banco: {IMPORT_SOURCES.find((s) => s.id === preview.source)?.label ?? preview.source}.
        </p>
        {preview.knownTemplate ? (
          <p className="mt-1 text-sm text-fg-muted">
            Formato já ensinado à app: <span className="text-fg">{preview.knownTemplate}</span>.
          </p>
        ) : null}
      </div>

      {erro}

      {preview.failedFiles.length > 0 ? (
        <p role="alert" className="rounded-inner border border-debt/30 bg-debt/10 px-4 py-3 text-sm text-debt">
          {preview.failedFiles.length === 1
            ? "Este ficheiro não foi lido e não entra nada dele: "
            : "Estes ficheiros não foram lidos e não entra nada deles: "}
          {preview.failedFiles.join(", ")}. Importa cada um à parte.
        </p>
      ) : null}

      {aCorrigir ? (
        <ColunasDoExtrato
          linhas={amostra?.rows ?? [preview.header]}
          cabecalho={amostra ? undefined : typeof linhaDosNomes === "number" ? linhaDosNomes : 0}
          mapa={preview.mapping}
        />
      ) : (
        <>
          <div>
            <h3 className="label">As primeiras linhas ficam assim</h3>
            <ul className="divide-y divide-hair2 border-y border-hair2">
              {preview.rows.slice(0, 3).map((r, i) => (
                <li key={`${r.uid}-${i}`} className="flex items-start justify-between gap-4 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="break-words text-fg">{r.description}</p>
                    <p className="text-[0.8125rem] text-fg-muted">
                      {dataPt(r.transactionDate)}, {r.amountCents < 0 ? "entrada" : "gasto"}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-fg tnum">
                    <span className="dinheiro">{formatCents(r.amountCents)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="label">Colunas usadas</h3>
            <ColunasLidas colunas={colunasDoExtrato(preview.mapping, preview.header)} />
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            {aoContinuar ? (
              <button type="button" onClick={aoContinuar} className="btn-primary min-h-[2.75rem]">
                Está certo, continuar
              </button>
            ) : null}
            {/* As colunas apontadas valem para todos os ficheiros do envio, e
                dois ficheiros podem não ter as mesmas. Sem linha de nomes não há
                por onde apontar, e a primeira transação perdia-se. */}
            {preview.fileCount === 1 ? podeCorrigir ? (
              <button type="button" onClick={() => setACorrigir(true)} className="btn-secondary min-h-[2.75rem]">
                Corrigir as colunas
              </button>
            ) : null : (
              <p className="self-center text-[0.8125rem] text-fg-muted">
                Para corrigir colunas, importa um ficheiro de cada vez.
              </p>
            )}
          </div>
        </>
      )}
    </section>
  );
}

function Ler() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary min-h-[2.75rem] w-full shrink-0 sm:w-auto sm:px-8">
      {pending ? "A ler o ficheiro…" : "Ler o ficheiro"}
    </button>
  );
}
