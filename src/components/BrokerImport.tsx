"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useFormState, useFormStatus } from "react-dom";
import {
  previewBrokerAction,
  commitBrokerAction,
  type BrokerState,
} from "@/app/(app)/patrimonio/importar/actions";
import type { BrokerFilePreview, BrokerPreview } from "@/lib/services/broker-import";
import { formatCents } from "@/lib/domain";
import { quantos } from "@/lib/texto";
import { ComoSeCalcula } from "./ui/ComoSeCalcula";
import { AmostraDoFicheiro, ColunasLidas, opcoesDeColuna } from "./importar/Amostra";
import { BarraDeGuardar, semEnter } from "./importar/BarraDeGuardar";
import { LerComEstas } from "./importar/ColunasDoExtrato";
import { Passos, useInicioDoPasso, type Passo } from "./importar/Passos";
import { colunasDaCorretora, resumoDaCorretora } from "./importar/revisao";
import { ZonaDeFicheiro } from "./importar/ZonaDeFicheiro";

const empty: BrokerState = {};

/**
 * Importar da corretora.
 *
 * Um sítio só, e vários ficheiros de uma vez. Antes havia dois separadores,
 * "Movimentos" e "Posições", e a pessoa tinha de saber qual dos dois tinha na
 * mão. Não tem de saber: **a diferença lê-se no ficheiro**. Um extrato de
 * transações traz datas a sério, uma lista de posições não. Pede-se só "o
 * ficheiro da corretora" e diz-se depois o que se percebeu que ele é.
 *
 * Vários de uma vez porque é assim que eles vêm: um por ano, ou um por conta. E
 * um que falhe não estraga os outros.
 */
export function BrokerImport() {
  // Recomeçar é montar de novo: não sobra nada do ficheiro anterior.
  const [vez, setVez] = useState(0);
  return <Assistente key={vez} recomecar={() => setVez((v) => v + 1)} />;
}

function Assistente({ recomecar }: { recomecar: () => void }) {
  const [leitura, lerFicheiros] = useFormState(previewBrokerAction, empty);
  const [passo, setPasso] = useState<Passo>(1);
  // Mudou-se o ficheiro depois de ler: o que se leu já não serve.
  const [mudou, setMudou] = useState(false);
  const [guardado, setGuardado] = useState<string | null>(null);

  const preview = leitura.preview;
  const haQueGuardar = preview?.files.some((f) => f.kind) ?? false;

  const [vista, setVista] = useState(leitura);
  const [vez, setVez] = useState(0);
  if (leitura !== vista) {
    setVista(leitura);
    setVez(vez + 1);
    setMudou(false);
    // Lido a partir do segundo passo, as colunas foram apontadas à mão.
    if (preview) setPasso(passo === 2 && haQueGuardar ? 3 : 2);
  }

  const topo = useInicioDoPasso(guardado ? "guardado" : passo);
  const ate: Passo = mudou || !preview ? 1 : haQueGuardar ? 3 : 2;

  if (guardado) {
    return (
      <div ref={topo} tabIndex={-1} className="scroll-mt-24 space-y-6 outline-none">
        <Passos atual={3} feito aoIr={setPasso} />
        <section className="card flex flex-col items-center px-6 py-9 text-center">
          <h2 className="font-display text-xl font-semibold tracking-tight text-fg">Está guardado</h2>
          <p role="status" className="mt-1.5 text-sm text-fg">{guardado}</p>
          <p className="mt-1 text-sm text-fg-muted">Onde há movimentos, a posição passa a sair deles.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link href="/patrimonio/ativos" className="btn-primary">Ver os ativos</Link>
            <button type="button" onClick={recomecar} className="btn-secondary">Importar outro</button>
          </div>
        </section>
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

      <form action={lerFicheiros}>
        <div hidden={passo !== 1} onChange={() => setMudou(true)}>
          <div className="card space-y-5 p-4 sm:p-6">
            <ZonaDeFicheiro
              id="broker-files"
              name="files"
              rotulo="Escolhe os ficheiros da corretora"
              accept=".xlsx,.xls,.csv,.txt,.tsv"
              formatos="Excel ou CSV, até dez de uma vez."
              seNaoCouber="Exporta da corretora um período mais curto, ou em CSV."
            />
            {passo === 1 ? erro : null}
            <Ler />
          </div>
          <ComoSeCalcula titulo="Que ficheiro devo tirar da corretora?" className="mt-3">
            <p>
              O extrato de transações é o melhor: traz as datas, e com elas a
              rentabilidade. Se só tiveres a lista de posições, também serve. A app
              percebe qual deles é.
            </p>
            <p>Importar o mesmo ficheiro outra vez não duplica nada.</p>
          </ComoSeCalcula>
        </div>

        {passo === 2 && preview ? (
          <Colunas
            preview={preview}
            erro={erro}
            aoContinuar={haQueGuardar ? () => setPasso(3) : null}
            aoVoltar={() => setPasso(1)}
          />
        ) : null}
      </form>

      {/* Escondida e não desmontada: voltar atrás não perde o que se escolheu. */}
      {preview && haQueGuardar ? (
        <div hidden={passo !== 3}>
          <Confirmar key={vez} preview={preview} aoGuardar={setGuardado} />
        </div>
      ) : null}
    </div>
  );
}

const TIPO = { movimentos: "Extrato de movimentos", posicoes: "Lista de posições" } as const;

/** O que se percebeu de cada ficheiro, antes de ver o que vai entrar. */
function Colunas({
  preview,
  erro,
  aoContinuar,
  aoVoltar,
}: {
  preview: BrokerPreview;
  erro: React.ReactNode;
  aoContinuar: (() => void) | null;
  aoVoltar: () => void;
}) {
  // O painel de colunas só faz sentido com um ficheiro: é para ensinar um
  // formato, e ensinar dois ao mesmo tempo não se percebe.
  const unico = preview.files.length === 1 ? preview.files[0]! : null;
  const podeApontar = unico !== null && unico.sample.length > 0;
  const [aCorrigir, setACorrigir] = useState(podeApontar && !unico.kind);
  const inicio = useInicioDoPasso<HTMLElement>(aCorrigir);
  const porReconhecer = preview.files.filter((f) => !f.kind).length;

  return (
    <section ref={inicio} tabIndex={-1} className="scroll-mt-24 outline-none card space-y-5 p-4 sm:p-6">
      <h2 className="font-display text-xl font-semibold tracking-tight text-fg">
        {unico
          ? unico.kind
            ? `${TIPO[unico.kind]}, ${quantos(unico.totalRows, "linha")}`
            : podeApontar
              ? "Que colunas são estas?"
              : "Não deu para ler o ficheiro"
          : `${preview.files.length - porReconhecer} de ${preview.files.length} ficheiros lidos`}
      </h2>

      {erro}

      <ul className="space-y-5">
        {preview.files.map((f, i) => (
          <li key={f.fileName + i}>
            <p className="break-words text-sm font-medium text-fg">{f.fileName}</p>
            {!unico && f.kind ? (
              <p className="text-[0.8125rem] text-fg-muted">
                {TIPO[f.kind]}, {quantos(f.totalRows, "linha")}
              </p>
            ) : null}
            {f.problem && !(aCorrigir && podeApontar) ? (
              <p role="alert" className="mt-1 text-sm text-debt">{f.problem}</p>
            ) : null}
            {/* Um mapeamento que ninguém confirmou tem de se identificar como
                tal, e dizer o que percebeu, para se poder conferir antes de gravar. */}
            {f.readByAi ? (
              <p className="mt-2 rounded-inner border border-warn/40 bg-warn/10 px-3 py-2 text-[0.8125rem] text-fg">
                Colunas apontadas por IA. {f.aiNote ? `${f.aiNote} ` : ""}Confere-as antes de continuar.
              </p>
            ) : null}
            {f.kind && !aCorrigir ? (
              <div className="mt-2">
                <ColunasLidas colunas={colunasDaCorretora(f.mapping, f.header)} />
              </div>
            ) : null}
          </li>
        ))}
      </ul>

      {aCorrigir && unico ? (
        <PainelDeColunas file={unico} />
      ) : (
        <>
          {!unico && porReconhecer > 0 ? (
            <p className="text-sm text-fg-muted">
              Para apontares as colunas de um ficheiro por reconhecer, importa-o sozinho.
            </p>
          ) : null}
          <div className="flex flex-col gap-2 sm:flex-row">
            {aoContinuar ? (
              <button type="button" onClick={aoContinuar} className="btn-primary min-h-[2.75rem]">
                Está certo, continuar
              </button>
            ) : (
              <button type="button" onClick={aoVoltar} className="btn-primary min-h-[2.75rem]">
                Escolher outro ficheiro
              </button>
            )}
            {podeApontar ? (
              <button type="button" onClick={() => setACorrigir(true)} className="btn-secondary min-h-[2.75rem]">
                Corrigir as colunas
              </button>
            ) : null}
          </div>
        </>
      )}
    </section>
  );
}

/**
 * Onde estão as colunas.
 *
 * Aparece tanto quando a deteção falha como quando ela acerta mal, que é o caso
 * mais comum. Fica dentro do formulário do ficheiro de propósito: o ficheiro
 * continua escolhido, e corrigir uma coluna é carregar outra vez no botão.
 *
 * **Indicar a coluna da data é o que decide o tipo.** Com data é um extrato de
 * movimentos, sem data é uma lista de posições. É a mesma regra da deteção
 * automática, e não fazia sentido serem duas.
 */
function PainelDeColunas({ file }: { file: BrokerFilePreview }) {
  const width = file.sample.reduce((m, r) => Math.max(m, r.length), 0);
  const [headerRow, setHeaderRow] = useState(file.mapping?.headerRow ?? 0);

  // Numa lista de posições, o preço e o valor têm outro nome no mapeamento.
  const pick = (...chaves: string[]) => {
    const v = chaves.map((k) => file.mapping?.[k]).find((n) => n !== undefined && n !== null && n >= 0);
    return v === undefined ? "" : String(v);
  };

  const options = opcoesDeColuna(
    Array.from({ length: width }, (_, i) => file.sample[headerRow]?.[i] ?? ""),
  );

  const field = (id: string, name: string, label: string, optional = false, outroNome = name) => (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <select
        id={id}
        name={name}
        required={!optional}
        className="select min-h-[2.75rem]"
        defaultValue={pick(name, outroNome)}
      >
        <option value="">{optional ? "Não vem no ficheiro" : "Escolher…"}</option>
        {options}
      </select>
    </div>
  );

  return (
    <div className="space-y-5">
      <input type="hidden" name="manual" value="1" />
      {file.kind ? null : (
        <p className="text-sm text-fg-muted">
          Ainda não conhecemos este formato. Aponta pelo menos o ativo e a quantidade,
          e fica aprendido para quem vier a seguir.
        </p>
      )}

      <AmostraDoFicheiro linhas={file.sample} cabecalho={headerRow} aoEscolher={setHeaderRow} />

      <div className="grid gap-4 sm:grid-cols-2">
        {field("t-name", "nameCol", "Ativo")}
        {field("t-qty", "quantityCol", "Quantidade")}
        {field("t-date", "dateCol", "Data", true)}
        {field("t-price", "priceCol", "Preço por unidade", true, "unitPriceCol")}
        {field("t-amount", "amountCol", "Valor da operação", true, "marketValueCol")}
        {field("t-cost", "unitCostCol", "Preço de compra", true)}
        {field("t-currency", "currencyCol", "Moeda", true)}
        {field("t-fx", "fxRateCol", "Taxa de câmbio", true)}
        {field("t-kind", "kindCol", "Compra ou venda", true)}
      </div>
      <p className="text-[0.8125rem] text-fg-muted">
        Com data é um extrato de movimentos, sem data é uma lista de posições. Sem a
        coluna de compra ou venda, uma quantidade negativa é uma venda.
      </p>

      <LerComEstas />
    </div>
  );
}

function Confirmar({
  preview,
  aoGuardar,
}: {
  preview: BrokerPreview;
  aoGuardar: (mensagem: string) => void;
}) {
  const [state, action] = useFormState(commitBrokerAction, empty);
  useEffect(() => {
    if (state.ok) aoGuardar(state.message ?? "Importado.");
  }, [state, aoGuardar]);

  // Uma escolha por ficheiro: com dez ficheiros e centenas de linhas, escolher
  // linha a linha era pedir para ninguém escolher nada.
  const [chosen, setChosen] = useState(
    preview.files.map((f) => f.groups.length > 0 || f.holdings.length > 0),
  );
  const [label, setLabel] = useState("");

  // Só se aprende um formato de cada vez, e só quando ele foi apontado à mão.
  const ensinavel = preview.files.length === 1 && preview.files[0]!.fingerprint;

  const escolhidos = preview.files.filter((_, i) => chosen[i]);
  const payload = {
    groups: escolhidos.flatMap((f) => f.groups),
    holdings: escolhidos.flatMap((f) => f.holdings),
    saveTemplate:
      ensinavel && label.trim()
        ? {
            fingerprint: preview.files[0]!.fingerprint!,
            label: label.trim(),
            header: preview.files[0]!.header,
            mapping: preview.files[0]!.mapping!,
          }
        : null,
  };

  const r = resumoDaCorretora(escolhidos);
  const entra = [
    r.movimentos > 0 ? quantos(r.movimentos, "movimento") : null,
    r.posicoes > 0 ? quantos(r.posicoes, "posição", "posições") : null,
  ]
    .filter(Boolean)
    .join(" e ");

  return (
    <form action={action} onKeyDown={semEnter} className="space-y-5">
      <input type="hidden" name="payload" value={JSON.stringify(payload)} />

      <section className="card p-4 sm:p-6">
        <h2 className="font-display text-xl font-semibold tracking-tight text-fg">
          {entra ? `${r.movimentos + r.posicoes === 1 ? "Vai entrar" : "Vão entrar"} ${entra}` : "Nada de novo para entrar"}
        </h2>
        {r.movimentos > 0 ? (
          <p className="mt-1 text-sm text-fg-muted">
            Em {quantos(r.investimentos, "investimento")}
            {r.novos === 0
              ? ", que já tens na carteira"
              : r.novos === r.investimentos
                ? `, ${r.novos === 1 ? "que é novo" : "todos novos"}`
                : `, ${r.novos === 1 ? "1 deles novo" : `${r.novos} deles novos`}`}.
          </p>
        ) : null}
        {r.compradoCents > 0 || r.vendidoCents > 0 ? (
          <dl className="mt-4 flex flex-wrap gap-x-10 gap-y-3">
            {[
              ["Compras", r.compradoCents] as const,
              ["Vendas", r.vendidoCents] as const,
            ]
              .filter(([, v]) => v > 0)
              .map(([nome, v]) => (
                <div key={nome}>
                  <dt className="eyebrow">{nome}</dt>
                  <dd className="font-mono text-lg text-fg tnum">
                    <span className="dinheiro">{formatCents(v)}</span>
                  </dd>
                </div>
              ))}
          </dl>
        ) : null}
        {r.repetidos > 0 ? (
          <p className="mt-3 text-sm text-fg-muted">
            {r.repetidos === 1 ? "1 já estava registado e fica" : `${r.repetidos} já estavam registados e ficam`} de fora.
          </p>
        ) : null}
        {r.semCambio > 0 ? (
          <p className="mt-3 rounded-inner border border-warn/40 bg-warn/10 px-4 py-3 text-sm text-fg">
            {r.semCambio === 1
              ? "1 movimento em moeda estrangeira não traz taxa de câmbio e fica"
              : `${r.semCambio} movimentos em moeda estrangeira não trazem taxa de câmbio e ficam`}{" "}
            de fora. Guardar em euros, sem ela, dava um valor errado.
          </p>
        ) : null}
        {r.semValor > 0 ? (
          <p className="mt-3 rounded-inner border border-warn/40 bg-warn/10 px-4 py-3 text-sm text-fg">
            {r.semValor === 1 ? "1 movimento não traz valor e fica" : `${r.semValor} movimentos não trazem valor e ficam`} de fora.
          </p>
        ) : null}
      </section>

      <ul className="space-y-4">
        {preview.files.map((f, i) => (
          <FileCard
            key={f.fileName + i}
            file={f}
            sozinho={preview.files.length === 1}
            chosen={chosen[i]!}
            onToggle={(v) => setChosen((prev) => prev.map((x, idx) => (idx === i ? v : x)))}
          />
        ))}
      </ul>

      {ensinavel ? (
        <section className="card p-4 sm:p-5">
          <label className="label" htmlFor="tpl-broker">Nome deste formato, para o guardar (opcional)</label>
          <input
            id="tpl-broker"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="ex.: Degiro, transações"
            className="input max-w-sm"
            maxLength={60}
          />
          <p className="mt-1.5 text-[0.8125rem] text-fg-muted">
            Ficam só os nomes das colunas, nunca os teus valores. Serve a quem importar da mesma corretora.
          </p>
        </section>
      ) : null}

      <BarraDeGuardar
        desligado={!entra}
        erro={state.error}
        texto={entra ? `Guardar ${entra}` : "Nada a guardar"}
      >
        {r.compradoCents > 0 ? (
          // Com os dois tipos, o botão precisa da linha toda no telemóvel.
          <span className={r.posicoes > 0 && r.movimentos > 0 ? "hidden sm:inline" : undefined}>
            Compras{" "}
            <span className="block font-mono text-[0.9375rem] text-fg tnum sm:inline"><span className="dinheiro">{formatCents(r.compradoCents)}</span></span>
          </span>
        ) : null}
      </BarraDeGuardar>
    </form>
  );
}

/** Quantas posições se veem sem pedir mais. */
const A_VISTA = 12;

function FileCard({
  file,
  sozinho,
  chosen,
  onToggle,
}: {
  file: BrokerFilePreview;
  /** Com um ficheiro só, não há o que escolher. */
  sozinho: boolean;
  chosen: boolean;
  onToggle: (v: boolean) => void;
}) {
  const nada = file.groups.length === 0 && file.holdings.length === 0;
  const resto = file.holdings.slice(A_VISTA);

  return (
    <li className="card p-4 sm:p-5">
      {sozinho ? (
        <p className="break-words text-sm font-medium text-fg">{file.fileName}</p>
      ) : (
        <label className="flex min-h-[2.5rem] cursor-pointer items-center gap-3 text-sm font-medium text-fg">
          <input
            type="checkbox"
            checked={chosen}
            disabled={nada}
            onChange={(e) => onToggle(e.target.checked)}
            className="h-5 w-5 shrink-0 accent-marca"
          />
          <span className="min-w-0 break-words">{file.fileName}</span>
        </label>
      )}
      {file.problem ? <p className="mt-1 text-sm text-debt">{file.problem}</p> : null}
      {nada && !file.problem ? (
        <p className="mt-1 text-sm text-fg-muted">Já está tudo registado.</p>
      ) : null}

      {chosen && file.groups.length > 0 ? (
        <ul className="mt-1 divide-y divide-hair2">
          {file.groups.map((g) => {
            const compras = g.trades.filter((t) => t.kind === "compra").length;
            const vendas = g.trades.filter((t) => t.kind === "venda").length;
            const { compradoCents, semCambio } = resumoDaCorretora([{ groups: [g], holdings: [], duplicates: 0 }]);
            return (
              <li key={g.name} className="flex items-start justify-between gap-4 py-2.5">
                <div className="min-w-0">
                  <p className="break-words text-sm text-fg">{g.name}</p>
                  <p className="text-[0.8125rem] text-fg-muted">
                    {[
                      compras > 0 ? quantos(compras, "compra") : null,
                      vendas > 0 ? quantos(vendas, "venda") : null,
                      g.duplicates > 0 ? quantos(g.duplicates, "repetido") : null,
                      semCambio > 0 ? `${semCambio} sem câmbio, de fora` : null,
                      g.existingAssetId ? "junta-se ao que já tens" : "investimento novo",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                {compradoCents > 0 ? (
                  <p className="shrink-0 font-mono text-sm text-fg tnum">
                    <span className="sr-only">Comprado: </span>
                    <span className="dinheiro">{formatCents(compradoCents)}</span>
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}

      {chosen && file.holdings.length > 0 ? (
        <>
          <Posicoes holdings={file.holdings.slice(0, A_VISTA)} />
          {resto.length > 0 ? (
            <ComoSeCalcula titulo={`Ver mais ${resto.length}`} className="[&>div]:max-w-none">
              <Posicoes holdings={resto} />
            </ComoSeCalcula>
          ) : null}
        </>
      ) : null}
    </li>
  );
}

function Posicoes({ holdings }: { holdings: BrokerFilePreview["holdings"] }) {
  return (
    <ul className="mt-1 divide-y divide-hair2">
      {holdings.map((h, i) => (
        <li key={`${h.name}-${i}`} className="flex items-start justify-between gap-4 py-2.5">
          <p className="min-w-0 break-words text-sm text-fg">{h.name}</p>
          <p className="shrink-0 text-right text-[0.8125rem] text-fg-muted">
            <span className="so-aberto block font-mono text-sm text-fg">{h.quantity} un.</span>
            {h.unitPriceCents !== null ? (
              <>hoje a <span className="preco-un font-mono">{formatCents(h.unitPriceCents)}</span></>
            ) : null}
          </p>
        </li>
      ))}
    </ul>
  );
}

function Ler() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-primary min-h-[2.75rem] w-full shrink-0 sm:w-auto sm:px-8">
      {pending ? "A ler…" : "Ler os ficheiros"}
    </button>
  );
}
