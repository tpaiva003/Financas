"use client";

/**
 * O corpo do formulário de despesa, igual ao criar e ao editar.
 *
 * Eram duas cópias, e divergiam. O que muda entre criar e editar chega por
 * props; o que se pergunta, e por que ordem, está só aqui.
 *
 * A ordem é a da importância: quanto, em quê, quem pagou e como se divide. O
 * resto já vem preenchido e fica em "Mais detalhes".
 */

import { useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Avatar } from "@/components/ui/Avatar";
import { Icone } from "@/components/ui/Icones";
import { CategoryCombobox } from "@/components/CategoryCombobox";
import { QuotaLida } from "@/components/QuotaLida";
import { palavrasDoMontante, type Split } from "@/lib/domain";
import { parseMoneyToCents } from "@/lib/money-input";
import {
  partesPrevistas,
  trocarSinal,
  type ModoDeDividir,
  type Participante,
} from "@/lib/despesa-formulario";
import type { Category } from "@/lib/data";

export interface ValoresDaDespesa {
  description: string;
  amount: string;
  transactionDate: string;
  categoryId: string;
  payerId: string;
  kind: "shared" | "personal";
  splitType: ModoDeDividir;
  soleId: string;
  percentA: number;
  visibleToPartner: boolean;
}

/** As margens de rolagem são para o campo focado não ficar atrás da barra. */
export const FORMULARIO = "space-y-4 [&_input]:scroll-mb-44 [&_input]:scroll-mt-24 [&_select]:scroll-mb-44";

const ESCOLHA =
  "flex min-h-[2.75rem] min-w-0 cursor-pointer items-center justify-center gap-2 rounded-inner border px-3 py-2 text-center text-sm font-medium transition-colors";
const ESCOLHIDA = "border-marca-tinta/50 bg-marca/15 text-marca-tinta";
const POR_ESCOLHER = "border-hair text-fg-muted hover:text-fg";

export function CamposDaDespesa({
  categories,
  members,
  inicial,
  hoje,
  focarValor = false,
  descriptions = [],
  soPartilhada = false,
  aEditar = false,
  reciboEmCima = false,
  recibo,
  proposta,
  divisaoGravada,
  guardar,
  erro,
}: {
  categories: Category[];
  members: Participante[];
  inicial: ValoresDaDespesa;
  hoje: string;
  focarValor?: boolean;
  descriptions?: string[];
  /** Quem só submete não tem despesas pessoais. */
  soPartilhada?: boolean;
  /**
   * Os detalhes abrem à chegada, porque costuma ser lá que está o que se vem
   * corrigir. E a categoria é uma lista: com uma já escrita, o campo
   * pesquisável só voltava a sugerir essa.
   */
  aEditar?: boolean;
  /** Com a leitura de recibos ligada, a fotografia preenche o resto: vem antes. */
  reciboEmCima?: boolean;
  recibo: ReactNode;
  /** O que se leu do recibo. `chave` muda a cada leitura. */
  proposta?: (Partial<ValoresDaDespesa> & { chave: number }) | null;
  /** Só quando a divisão gravada não tem campo aqui: oferece-se mantê-la. */
  divisaoGravada?: Split;
  /** O texto do botão. Por omissão é o que o sinal do valor pede. */
  guardar?: string;
  erro?: string;
}) {
  const [amountStr, setAmountStr] = useState(inicial.amount);
  const [payerId, setPayerId] = useState(inicial.payerId);
  const [descricao, setDescricao] = useState(inicial.description);
  const [data, setData] = useState(inicial.transactionDate);
  const [categoryId, setCategoryId] = useState(inicial.categoryId);
  const [kind, setKind] = useState(inicial.kind);
  const [modo, setModo] = useState<ModoDeDividir>(inicial.splitType);
  const [percentA, setPercentA] = useState(inicial.percentA);
  const [soleId, setSoleId] = useState(inicial.soleId || members[0]?.id || "");
  const [detalhes, setDetalhes] = useState(aEditar);
  const [lida, setLida] = useState(0);
  const campoDoValor = useRef<HTMLInputElement>(null);

  // Preenche uma vez por leitura, sem tocar no que a pessoa escrever depois. Os
  // detalhes abrem-se: a data e a categoria também se têm de conferir.
  if (proposta && proposta.chave !== lida) {
    setLida(proposta.chave);
    if (proposta.amount !== undefined) setAmountStr(proposta.amount);
    if (proposta.description !== undefined) setDescricao(proposta.description);
    if (proposta.transactionDate !== undefined) setData(proposta.transactionDate);
    if (proposta.categoryId !== undefined) setCategoryId(proposta.categoryId);
    setDetalhes(true);
  }

  const amountCents = parseMoneyToCents(amountStr);
  /**
   * Um valor negativo é dinheiro que entra, e a app di-lo. A conta é a mesma:
   * a divisão aplica-se ao sinal que lá está, e quem recebeu fica a dever a
   * parte do outro. Só com o sinal escrito as palavras já mudam.
   */
  const entrada = amountCents < 0 || /^\s*[-−]/.test(amountStr);
  const palavras = palavrasDoMontante(entrada ? -1 : 1);

  const par = members.length === 2;
  // Uma percentagem entre mais de duas pessoas não se escolhe aqui, e a ação
  // grava-a em partes iguais: o ecrã tem de dizer o mesmo.
  const modoReal: ModoDeDividir = modo === "PERCENT" && !par ? "EQUAL" : modo;
  const partilhada = soPartilhada || kind === "shared";
  // Quem só submete, num ambiente de uma pessoa só: não há nada a decidir.
  const semEscolha = soPartilhada && members.length < 2 && !divisaoGravada;
  const partes = partesPrevistas({
    amountCents,
    modo: modoReal,
    percentA,
    soleId,
    payerId,
    data,
    membros: members,
    gravada: divisaoGravada,
  });

  const nomeDaCategoria = categories.find((c) => c.id === categoryId)?.name ?? "sem categoria";
  const quando =
    data === hoje
      ? "hoje"
      : data
        ? new Date(data).toLocaleDateString("pt-PT", { dateStyle: "medium", timeZone: "UTC" })
        : "sem data";

  return (
    <>
      <div className="card space-y-5 p-5 sm:p-6">
        <div>
          <label className="label" htmlFor="amount">Valor</label>
          <div className="flex items-baseline gap-2">
            <span aria-hidden className="font-display text-3xl text-fg-faint">€</span>
            <input
              ref={campoDoValor}
              id="amount"
              name="amount"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              required
              autoFocus={focarValor}
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              placeholder="0,00"
              className="w-full min-w-0 border-0 bg-transparent p-0 font-display text-5xl font-semibold tracking-tight tnum text-fg placeholder:text-fg-faint/40 focus:outline-none focus:ring-0 focus-visible:shadow-[0_2px_0_0_rgb(var(--c-fg)/0.6)]"
            />
          </div>
          <div className="-mb-3 mt-1 flex flex-wrap items-center gap-x-2 text-[0.8125rem]">
            {entrada ? <span className="text-credit">Dinheiro que entrou, a dividir.</span> : null}
            <button
              type="button"
              onClick={() => {
                setAmountStr(trocarSinal(amountStr));
                campoDoValor.current?.focus();
              }}
              className="min-h-[2.5rem] text-left text-fg-muted underline decoration-hair underline-offset-4 transition-colors hover:text-fg"
            >
              {entrada ? "Afinal é uma despesa" : "Foi dinheiro que entrou?"}
            </button>
          </div>
        </div>

        {reciboEmCima ? recibo : null}

        <div>
          <label className="label" htmlFor="description">Descrição</label>
          <input
            id="description"
            name="description"
            type="text"
            required
            maxLength={200}
            list={descriptions.length > 0 ? "desc-suggestions" : undefined}
            autoComplete="off"
            enterKeyHint="next"
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            placeholder="Ex.: Continente, jantar…"
            className="input"
          />
          {descriptions.length > 0 ? (
            <datalist id="desc-suggestions">
              {descriptions.map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
          ) : null}
        </div>

        <fieldset>
          <legend className="label">{palavras.quemMoveu}</legend>
          <div className={`grid grid-cols-2 gap-2 ${members.length > 2 ? "sm:grid-cols-3" : ""}`}>
            {members.map((m) => (
              <Escolha
                key={m.id}
                name="payerId"
                obrigatoria
                value={m.id}
                escolhida={payerId === m.id}
                aoEscolher={() => setPayerId(m.id)}
              >
                <Avatar id={m.id} nome={m.name} className="h-6 w-6 text-[0.75rem]" />
                <span className="min-w-0">{m.name}</span>
              </Escolha>
            ))}
          </div>
        </fieldset>
      </div>

      {/* Escondido e não retirado: os campos escondidos seguem na mesma. */}
      <div className={semEscolha ? "hidden" : "card space-y-5 p-5 sm:p-6"}>
        {soPartilhada ? null : (
          <fieldset>
            <legend className="label">De quem é</legend>
            <div className="grid grid-cols-2 gap-2">
              <Escolha name="tipo" value="shared" escolhida={kind === "shared"} aoEscolher={() => setKind("shared")}>
                Partilhada
              </Escolha>
              <Escolha name="tipo" value="personal" escolhida={kind === "personal"} aoEscolher={() => setKind("personal")}>
                Pessoal
              </Escolha>
            </div>
          </fieldset>
        )}
        <input type="hidden" name="kind" value={partilhada ? "shared" : "personal"} />

        {partilhada ? (
          <div className="space-y-4">
            {members.length > 1 || divisaoGravada ? (
              <fieldset>
                <legend className="label">Como se divide</legend>
                <div className="grid grid-cols-2 gap-2">
                  {divisaoGravada ? (
                    <Escolha name="modo" value="KEEP" escolhida={modoReal === "KEEP"} aoEscolher={() => setModo("KEEP")}>
                      Como está agora
                    </Escolha>
                  ) : null}
                  <Escolha name="modo" value="EQUAL" escolhida={modoReal === "EQUAL"} aoEscolher={() => setModo("EQUAL")}>
                    {par ? "A meias" : "Partes iguais"}
                  </Escolha>
                  {par ? (
                    <>
                      <Escolha name="modo" value="PERCENT" escolhida={modoReal === "PERCENT"} aoEscolher={() => setModo("PERCENT")}>
                        Por percentagem
                      </Escolha>
                      {members.map((m) => (
                        <Escolha
                          key={m.id}
                          name="modo"
                          value={m.id}
                          escolhida={modoReal === "SOLE" && soleId === m.id}
                          aoEscolher={() => {
                            setModo("SOLE");
                            setSoleId(m.id);
                          }}
                        >
                          Só de {m.name}
                        </Escolha>
                      ))}
                    </>
                  ) : (
                    <Escolha name="modo" value="SOLE" escolhida={modoReal === "SOLE"} aoEscolher={() => setModo("SOLE")}>
                      Só de uma pessoa
                    </Escolha>
                  )}
                </div>
              </fieldset>
            ) : null}

            {!par && members.length > 1 && modoReal === "SOLE" ? (
              <fieldset>
                <legend className="label">De que pessoa</legend>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {members.map((m) => (
                    <Escolha key={m.id} name="dequem" value={m.id} escolhida={soleId === m.id} aoEscolher={() => setSoleId(m.id)}>
                      <Avatar id={m.id} nome={m.name} className="h-6 w-6 text-[0.75rem]" />
                      <span className="min-w-0">{m.name}</span>
                    </Escolha>
                  ))}
                </div>
              </fieldset>
            ) : null}

            <input type="hidden" name="splitType" value={modoReal === "KEEP" ? "EQUAL" : modoReal} />
            {modoReal === "KEEP" ? <input type="hidden" name="manterDivisao" value="1" /> : null}
            {modoReal === "SOLE" ? <input type="hidden" name="soleMemberId" value={soleId} /> : null}
            {modoReal === "PERCENT" ? (
              <>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={percentA}
                  onChange={(e) => setPercentA(Number(e.target.value))}
                  className="h-10 w-full accent-marca"
                  aria-label={`Percentagem de ${members[0]!.name}`}
                  aria-valuetext={`${members[0]!.name} ${percentA}%, ${members[1]!.name} ${100 - percentA}%`}
                />
                <input type="hidden" name="percentA" value={percentA} />
              </>
            ) : null}

            {amountCents !== 0 && members.length > 1 ? (
              <div className="border-t border-hair2 pt-4">
                <p className="eyebrow mb-2">Cabe a cada pessoa</p>
                <ul className="space-y-2">
                  {members.map((m, i) => (
                    <QuotaLida
                      key={m.id}
                      id={m.id}
                      nome={m.name}
                      pct={modoReal === "PERCENT" ? (i === 0 ? percentA : 100 - percentA) : undefined}
                      cents={partes[m.id] ?? 0}
                      verbo={palavras.verboDaQuota}
                    />
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : (
          <label className="flex min-h-[2.5rem] cursor-pointer items-center gap-3 text-sm text-fg">
            <input
              type="checkbox"
              name="visibleToPartner"
              defaultChecked={inicial.visibleToPartner}
              className="h-5 w-5 shrink-0 rounded border-hair bg-panel2 accent-marca"
            />
            Mostrar também às outras pessoas do ambiente
          </label>
        )}
      </div>

      {/* Um campo inválido aqui dentro, fechado, travava o envio sem ninguém
          ver porquê. Abre-se antes de o browser lhe dar o foco. */}
      <details
        className="card group/mais"
        open={detalhes}
        onToggle={(e) => setDetalhes(e.currentTarget.open)}
        onInvalidCapture={(e) => {
          e.currentTarget.open = true;
        }}
      >
        <summary className="flex min-h-[3.5rem] cursor-pointer list-none items-center gap-3 rounded-2xl px-5 py-3 sm:px-6 [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium text-fg">Mais detalhes</span>
            <span className="block text-[0.8125rem] text-fg-muted">
              Data: {quando}. Categoria: {nomeDaCategoria}.
            </span>
          </span>
          <Icone
            nome="baixo"
            className="shrink-0 text-fg-muted transition-transform duration-150 group-open/mais:rotate-180"
          />
        </summary>
        <div className="space-y-5 px-5 pb-5 pt-1 sm:px-6 sm:pb-6">
          <div className="grid gap-5 sm:grid-cols-2 sm:gap-4">
            <div>
              <label className="label" htmlFor="transactionDate">Data</label>
              <input
                id="transactionDate"
                name="transactionDate"
                type="date"
                required
                value={data}
                onChange={(e) => setData(e.target.value)}
                className="input"
              />
            </div>
            <div>
              <label className="label" htmlFor="categoryId">Categoria</label>
              {aEditar ? (
                <select
                  id="categoryId"
                  name="categoryId"
                  className="select"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                >
                  <option value="">Sem categoria</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.icon ? `${c.icon} ` : ""}{c.name}
                    </option>
                  ))}
                </select>
              ) : (
                <CategoryCombobox
                  key={lida}
                  categories={categories}
                  initialId={categoryId}
                  aoMudar={setCategoryId}
                />
              )}
            </div>
          </div>
          {reciboEmCima ? null : recibo}
        </div>
      </details>

      <BarraDeGuardar texto={guardar ?? palavras.guardar} erro={erro} />
    </>
  );
}

function Escolha({
  name,
  value,
  obrigatoria = false,
  escolhida,
  aoEscolher,
  children,
}: {
  name: string;
  value: string;
  obrigatoria?: boolean;
  escolhida: boolean;
  aoEscolher: () => void;
  children: ReactNode;
}) {
  return (
    <label
      className={`${ESCOLHA} has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-fg/60 ${
        escolhida ? ESCOLHIDA : POR_ESCOLHER
      }`}
    >
      <input
        type="radio"
        name={name}
        value={value}
        required={obrigatoria}
        checked={escolhida}
        onChange={aoEscolher}
        className="sr-only"
      />
      {children}
    </label>
  );
}

/**
 * O botão de gravar, sempre à vista.
 *
 * Fica por cima da barra de baixo, que existe abaixo de `lg`. Num ecrã baixo
 * (o teclado aberto, o telemóvel deitado) ou com a letra muito aumentada volta
 * ao fim do formulário: colado, tapava o campo em que se está a escrever.
 *
 * O erro vem aqui, junto de quem carregou: no topo do formulário ficava fora do
 * ecrã, e guardar parecia não fazer nada.
 */
function BarraDeGuardar({ texto, erro }: { texto: string; erro?: string }) {
  const { pending } = useFormStatus();
  return (
    <div className="sticky bottom-[calc(4.375rem+env(safe-area-inset-bottom))] z-10 -mx-5 bg-bg px-5 py-3 apertado:static apertado:mx-0 apertado:px-0 lg:bottom-0 lg:mx-0 lg:px-0 [@media(max-height:30rem)]:static">
      {erro ? (
        <p role="alert" className="mb-3 rounded-inner border border-debt/30 bg-debt/10 px-4 py-2.5 text-sm text-debt">
          {erro}
        </p>
      ) : null}
      <button type="submit" disabled={pending} className="btn-primary w-full py-3 text-base lg:w-auto lg:px-10">
        {pending ? "A guardar…" : texto}
      </button>
    </div>
  );
}
