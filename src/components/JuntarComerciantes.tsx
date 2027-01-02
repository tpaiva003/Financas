"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import {
  darNomeComercianteAction,
  juntarComerciantesAction,
  separarComercianteAction,
  tirarNomeComercianteAction,
} from "@/app/(app)/actions/comerciantes";
import { Icone } from "@/components/ui/Icones";
import { quantos } from "@/lib/texto";
import type { GrupoComerciante, PropostaDeJuncao, ResultadoJuncao } from "@/lib/domain";

type Acao = (formData: FormData) => Promise<ResultadoJuncao>;
type Enviar = (acao: Acao, formData: FormData) => void;

/** Perguntas à vista de cada vez. Mais do que isto deixa de ser lido. */
const A_VISTA = 3;

const vezes = (n: number) => quantos(n, "despesa");

/** O título de um formulário recolhido. Em `flex` o browser tira o triângulo. */
function Abre({ children }: { children: React.ReactNode }) {
  return (
    <summary className="flex min-h-[2.5rem] cursor-pointer list-none items-center gap-1 text-sm text-fg-muted hover:text-fg [&::-webkit-details-marker]:hidden">
      <Icone
        nome="seta"
        tamanho={14}
        className="shrink-0 transition-transform duration-150 group-open/abre:rotate-90"
      />
      {children}
    </summary>
  );
}

/**
 * Juntar comerciantes que são o mesmo sítio, dar-lhes nome, e desfazer.
 *
 * Nunca junta sozinho: as propostas são perguntas, e só um "Sim" grava. A
 * resposta de cada gesto aparece num sítio só, no topo, e recebe o foco: o
 * botão em que se carregou costuma desaparecer com a própria resposta, e quem
 * anda com o teclado ficava perdido no início da página.
 *
 * Vem recolhido: arruma-se de vez em quando, e quem abre a página vem ver gastos.
 */
export function JuntarComerciantes({
  spaceId,
  grupos,
  propostas,
}: {
  spaceId: string;
  grupos: GrupoComerciante[];
  propostas: PropostaDeJuncao[];
}) {
  const [resultado, setResultado] = useState<ResultadoJuncao>({});
  const [aEnviar, comecar] = useTransition();
  // Sobe a cada gravação, para os formulários voltarem ao início.
  const [versao, setVersao] = useState(0);
  const aviso = useRef<HTMLParagraphElement>(null);
  const [recusadas, recusar] = useRecusadas(spaceId);

  const enviar: Enviar = (acao, formData) =>
    comecar(async () => {
      try {
        const r = await acao(formData);
        setResultado(r);
        if (!r.error) setVersao((v) => v + 1);
      } catch {
        setResultado({ error: "Não consegui gravar. Vê a ligação e tenta outra vez." });
      }
    });

  useEffect(() => {
    if (resultado.error || resultado.message) aviso.current?.focus();
  }, [resultado]);

  // `null` até se saber o que já foi recusado: senão a pergunta piscava.
  const porResponder = recusadas ? propostas.filter((p) => !recusadas.includes(p.id)) : [];
  const juntos = grupos.filter((g) => g.membros.some((m) => m.key !== g.key));
  const comNome = grupos.filter((g) => g.nomeDado);

  return (
    <details className="card group/juntar p-5">
      <summary className="flex min-h-[2.5rem] cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block text-sm font-medium text-fg">Juntar comerciantes repetidos</span>
          {porResponder.length > 0 ? (
            <span className="text-xs text-marca-tinta">
              {quantos(porResponder.length, "junção a propor", "junções a propor")}
            </span>
          ) : null}
        </span>
        <Icone
          nome="seta"
          tamanho={16}
          className="shrink-0 text-fg-muted transition-transform duration-150 group-open/juntar:rotate-90"
        />
      </summary>
      <div className="space-y-5 pt-3">
        <p className="text-sm text-fg-muted">
          O mesmo sítio aparece escrito de várias maneiras no extrato. O que juntares aqui conta
          junto nos relatórios de todos neste ambiente. As despesas não mudam e podes desfazer.
        </p>

        <p
          ref={aviso}
          tabIndex={-1}
          // A barra de cima é fixa e tapava o aviso ao receber o foco.
          role={resultado.error ? "alert" : "status"}
          className={
            resultado.error
              ? "scroll-mt-24 rounded-inner border border-debt/30 bg-debt/10 px-3 py-2 text-sm text-debt"
              : resultado.message
                ? "scroll-mt-24 rounded-inner border border-marca/40 bg-marca/10 px-3 py-2 text-sm text-fg"
                : "sr-only"
          }
        >
          {resultado.error ?? resultado.message ?? ""}
        </p>

        {porResponder.length > 0 ? (
          <div className="space-y-3">
            {porResponder.slice(0, A_VISTA).map((p) => (
              <Proposta
                key={p.id}
                proposta={p}
                ocupado={aEnviar}
                enviar={enviar}
                recusar={() => {
                  recusar(p.id);
                  setResultado({ message: "Ficam separados. Não volto a perguntar nesta sessão." });
                }}
              />
            ))}
            {porResponder.length > A_VISTA ? (
              <p className="text-xs text-fg-faint">
                Há mais {porResponder.length - A_VISTA} para ver depois destas.
              </p>
            ) : null}
          </div>
        ) : recusadas ? (
          <p className="text-sm text-fg-muted">Nenhuma junção a propor por agora.</p>
        ) : null}

        {juntos.length > 0 ? (
          <div>
            <h3 className="label">Já juntos</h3>
            <ul className="divide-y divide-hair2">
              {juntos.map((g) => (
                <li key={g.key} className="py-3 first:pt-1 last:pb-0">
                  <p className="break-words text-sm font-medium text-fg">{g.label}</p>
                  <ul className="mt-1 space-y-1">
                    {g.membros.map((m) => (
                      <li key={m.key} className="flex min-h-[2.5rem] items-center justify-between gap-3 text-sm">
                        <span className="min-w-0 break-words text-fg-muted">
                          {m.label} <span className="text-xs text-fg-faint">· {vezes(m.count)}</span>
                        </span>
                        {m.key !== g.key ? (
                          <BotaoDeChave
                            texto="Separar"
                            rotulo={`Separar ${m.label} de ${g.label}`}
                            chave={m.key}
                            acao={separarComercianteAction}
                            ocupado={aEnviar}
                            enviar={enviar}
                          />
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {comNome.length > 0 ? (
          <div>
            <h3 className="label">Nomes dados</h3>
            <ul className="space-y-1">
              {comNome.map((g) => (
                <li key={g.key} className="flex min-h-[2.5rem] items-center justify-between gap-3 text-sm">
                  <span className="min-w-0 break-words text-fg-muted">{g.label}</span>
                  <BotaoDeChave
                    texto="Voltar ao original"
                    rotulo={`Voltar ao nome original de ${g.label}`}
                    chave={g.key}
                    acao={tirarNomeComercianteAction}
                    ocupado={aEnviar}
                    enviar={enviar}
                  />
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="space-y-3">
          {grupos.length > 1 ? (
            <details className="group/abre">
              <Abre>Juntar dois à mão</Abre>
              <form
                key={`juntar:${versao}`}
                action={(fd) => enviar(juntarComerciantesAction, fd)}
                className="painel mt-2 space-y-3"
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <Escolha id="juntar-a" name="key" label="Este" grupos={grupos} />
                  <Escolha id="juntar-b" name="key" label="É o mesmo que" grupos={grupos} />
                </div>
                <Nome id="juntar-nome" label="Nome a mostrar (opcional)" />
                <button type="submit" disabled={aEnviar} className="btn-secondary w-full sm:w-auto">
                  Juntar
                </button>
              </form>
            </details>
          ) : null}
          <details className="group/abre">
            <Abre>Dar nome a um comerciante</Abre>
            <form
              key={`nome:${versao}`}
              action={(fd) => enviar(darNomeComercianteAction, fd)}
              className="painel mt-2 space-y-3"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <Escolha id="nome-de" name="key" label="Comerciante" grupos={grupos} />
                <Nome id="nome-novo" label="Nome a mostrar" obrigatorio />
              </div>
              <button type="submit" disabled={aEnviar} className="btn-secondary w-full sm:w-auto">
                Guardar nome
              </button>
            </form>
          </details>
        </div>
      </div>
    </details>
  );
}

function Proposta({
  proposta,
  ocupado,
  enviar,
  recusar,
}: {
  proposta: PropostaDeJuncao;
  ocupado: boolean;
  enviar: Enviar;
  recusar: () => void;
}) {
  const id = `proposta-${proposta.id.replace(/[^a-z0-9]+/g, "-")}`;
  const varios = proposta.grupos.length > 2;
  return (
    <form action={(fd) => enviar(juntarComerciantesAction, fd)} className="painel space-y-3">
      <fieldset className="min-w-0">
        <legend className="text-sm font-medium text-fg">São o mesmo sítio?</legend>
        <input type="hidden" name="destino" value={proposta.destino} />
        <ul className="mt-1.5 space-y-1">
          {proposta.grupos.map((g) => (
            <li key={g.key} className="text-sm text-fg-muted">
              {/* Com três ou mais, pode ser que só alguns sejam o mesmo. */}
              {varios ? (
                <label className="flex min-h-[2.5rem] cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    name="key"
                    value={g.key}
                    defaultChecked
                    className="h-4 w-4 shrink-0 accent-marca"
                  />
                  <span className="min-w-0 break-words">
                    {g.label} <span className="text-xs text-fg-faint">· {vezes(g.count)}</span>
                  </span>
                </label>
              ) : (
                <span className="break-words">
                  <input type="hidden" name="key" value={g.key} />
                  {g.label} <span className="text-xs text-fg-faint">· {vezes(g.count)}</span>
                </span>
              )}
            </li>
          ))}
        </ul>
      </fieldset>
      <Nome id={`${id}-nome`} label="Nome a mostrar" valor={proposta.nome} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={ocupado} className="btn-secondary">
          Sim, juntar
        </button>
        <button type="button" disabled={ocupado} onClick={recusar} className="btn-ghost">
          Não
        </button>
      </div>
    </form>
  );
}

function BotaoDeChave({
  texto,
  rotulo,
  chave,
  acao,
  ocupado,
  enviar,
}: {
  texto: string;
  /** Diz a quem não vê a linha de que comerciante é este botão. */
  rotulo: string;
  chave: string;
  acao: Acao;
  ocupado: boolean;
  enviar: Enviar;
}) {
  return (
    <form action={(fd) => enviar(acao, fd)} className="shrink-0">
      <input type="hidden" name="key" value={chave} />
      <button
        type="submit"
        disabled={ocupado}
        aria-label={rotulo}
        className="btn-ghost min-h-[2.5rem] px-3 py-2 text-xs underline underline-offset-4"
      >
        {texto}
      </button>
    </form>
  );
}

function Escolha({
  id,
  name,
  label,
  grupos,
}: {
  id: string;
  name: string;
  label: string;
  grupos: GrupoComerciante[];
}) {
  return (
    <div className="min-w-0">
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <select id={id} name={name} required defaultValue="" className="select">
        <option value="" disabled>
          Escolhe…
        </option>
        {grupos.map((g) => (
          <option key={g.key} value={g.key}>
            {g.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function Nome({
  id,
  label,
  valor = "",
  obrigatorio = false,
}: {
  id: string;
  label: string;
  valor?: string;
  obrigatorio?: boolean;
}) {
  return (
    <div className="min-w-0">
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        name="nome"
        maxLength={60}
        required={obrigatorio}
        defaultValue={valor}
        autoComplete="off"
        className="input"
      />
    </div>
  );
}

/**
 * As perguntas a que se disse "Não", só nesta sessão do browser.
 *
 * Uma recusa guardada para sempre pedia outra tabela, e um "Não" dado à pressa
 * ficava sem forma de voltar atrás. Devolve `null` até ler o que há.
 */
function useRecusadas(spaceId: string): [string[] | null, (id: string) => void] {
  const [ids, setIds] = useState<string[] | null>(null);
  const chave = `comerciantes-recusados:${spaceId}`;

  useEffect(() => {
    try {
      const lido: unknown = JSON.parse(sessionStorage.getItem(chave) ?? "[]");
      setIds(Array.isArray(lido) ? lido.map(String) : []);
    } catch {
      setIds([]);
    }
  }, [chave]);

  const recusar = (id: string) => {
    const novas = [...(ids ?? []), id];
    setIds(novas);
    try {
      sessionStorage.setItem(chave, JSON.stringify(novas));
    } catch {
      // Sem armazenamento, a recusa vale até se sair da página.
    }
  };
  return [ids, recusar];
}
