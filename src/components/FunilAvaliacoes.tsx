"use client";

/**
 * O funil de avaliação: as empresas seguidas, por fase.
 *
 * **Um estudo é um registo datado.** Cada cartão mostra o dia em que foi feito,
 * porque os pressupostos de um DCF envelhecem depressa: uma apresentação de
 * resultados chega para invalidar o fluxo de caixa que serviu de base a tudo. Um
 * valor sem data lê-se como o valor de hoje, e é a partir dele que alguém compra.
 *
 * **Nem toda a linha tem estudo.** Uma empresa apontada e ainda por ler mostra o
 * nome, a data e as notas, e uma ligação que abre a avaliação já preenchida.
 *
 * **As janelas vivem aqui em cima e não em cada cartão.** Ao mudar de fase o
 * cartão passa para outra coluna e é desenhado de novo: uma janela que fosse
 * dele fechava-se, e a confirmação ia com ela.
 */

import { startTransition, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormState, useFormStatus } from "react-dom";
import {
  ETAPAS,
  ETAPA_EXPLICACAO,
  ETAPA_LABEL,
  formatNaMoeda,
  monogramFor,
  quantoFaltaDescer,
  type AvaliacaoNoFunil,
  type EtapaAvaliacao,
} from "@/lib/domain";
import { porFase, type FaseEscolhida } from "@/lib/funil-ecra";
import { pctTxt } from "@/lib/avaliacao-ecra";
import {
  apagarAvaliacaoAction,
  confirmarMoedaAvaliacaoAction,
  editarAvaliacaoAction,
  mudarEtapaAvaliacaoAction,
} from "@/app/(app)/actions/avaliacoes";
import type { ActionState } from "@/app/(app)/actions/_tipos";
import { AvaliacaoAnexos, type AnexoAvaliacaoView } from "./AvaliacaoAnexos";
import { EscolherMoeda } from "./EscolherMoeda";
import { Modal } from "./Modal";
import { Icone } from "./ui/Icones";
import { MenuDeLinha } from "./ui/MenuDeLinha";
import { Segmentos } from "./ui/Segmentos";

const vazio: ActionState = {};

type Janela = { tipo: "fase" | "notas" | "moeda" | "remover"; id: string };

export function FunilAvaliacoes({
  funil,
  fase: escolhida,
  anexosPorAvaliacao,
  podeResumir,
}: {
  funil: AvaliacaoNoFunil[];
  /** Só conta abaixo do computador: lá as colunas veem-se todas. */
  fase: FaseEscolhida;
  anexosPorAvaliacao: Record<string, AnexoAvaliacaoView[]>;
  podeResumir: boolean;
}) {
  const [janela, setJanela] = useState<Janela | null>(null);
  const [mudou, setMudou] = useState<{ id: string; para: EtapaAvaliacao } | null>(null);

  const fases = porFase(funil);
  const aberta = janela ? funil.find((a) => a.id === janela.id) : undefined;
  // A ação não devolve resposta: só se confirma o que os dados já mostram.
  const mudada = mudou ? funil.find((a) => a.id === mudou.id && a.etapa === mudou.para) : undefined;
  const fechar = () => setJanela(null);
  const vaziaEscolhida =
    escolhida !== "todas" && fases.find((f) => f.fase === escolhida)!.empresas.length === 0;

  return (
    <div className="space-y-4">
      <Segmentos
        rotulo="Fase"
        atual={escolhida}
        className="xl:hidden"
        opcoes={[
          { id: "todas", label: <Contada texto="Todas" n={funil.length} />, href: "/patrimonio/avaliacoes" },
          ...fases.map((f) => ({
            id: f.fase,
            label: <Contada texto={ETAPA_LABEL[f.fase]} n={f.empresas.length} />,
            href: `/patrimonio/avaliacoes?fase=${f.fase}`,
          })),
        ]}
      />

      <p role="status" className={mudada ? "text-sm text-fg-muted" : "sr-only"}>
        {mudada ? `${mudada.nome} passou para "${ETAPA_LABEL[mudada.etapa]}".` : ""}
      </p>

      {vaziaEscolhida ? (
        <p className="card p-5 text-sm leading-relaxed text-fg-muted xl:hidden">
          Nenhuma empresa nesta fase. {ETAPA_EXPLICACAO[escolhida]}
        </p>
      ) : null}

      <div className="space-y-6 xl:grid xl:grid-cols-4 xl:items-start xl:gap-4 xl:space-y-0">
        {fases.map(({ fase, empresas }) => {
          const arquivo = fase === "arquivada";
          const aVista = empresas.length > 0 && (escolhida === "todas" || escolhida === fase);
          return (
            <section
              key={fase}
              aria-labelledby={`fase-${fase}`}
              className={`min-w-0 ${aVista ? "" : "hidden"} ${
                // O arquivo é consulta, não é uma fase em curso: fica por baixo
                // das quatro, à largura toda, e só se tiver alguma coisa.
                arquivo ? (empresas.length > 0 ? "xl:col-span-4 xl:mt-4 xl:block" : "") : "xl:block"
              }`}
            >
              <h2 id={`fase-${fase}`} className="flex items-baseline gap-2 text-sm font-medium text-fg">
                {ETAPA_LABEL[fase]}
                <span className="font-mono text-xs tnum text-fg-muted">{empresas.length}</span>
              </h2>
              <p className={`mt-0.5 text-xs leading-snug text-fg-faint ${arquivo ? "" : "xl:min-h-[2.1rem]"}`}>
                {ETAPA_EXPLICACAO[fase]}
              </p>
              {empresas.length > 0 ? (
                <ul
                  className={`mt-3 grid items-start gap-3 sm:grid-cols-2 ${arquivo ? "xl:grid-cols-4" : "xl:grid-cols-1"}`}
                >
                  {empresas.map((a) => (
                    <Cartao
                      key={a.id}
                      a={a}
                      anexos={(anexosPorAvaliacao[a.id] ?? []).length}
                      abrir={(tipo) => setJanela({ tipo, id: a.id })}
                    />
                  ))}
                </ul>
              ) : (
                <p className="mt-3 rounded-2xl border border-dashed border-hair px-4 py-6 text-center text-xs text-fg-faint">
                  Nenhuma
                </p>
              )}
            </section>
          );
        })}
      </div>

      {janela && aberta ? (
        janela.tipo === "fase" ? (
          <MudarDeFase a={aberta} aoFechar={fechar} aoMudar={(para) => setMudou({ id: aberta.id, para })} />
        ) : janela.tipo === "moeda" ? (
          <ConfirmarMoeda a={aberta} aoFechar={fechar} />
        ) : janela.tipo === "remover" ? (
          <Remover a={aberta} anexos={(anexosPorAvaliacao[aberta.id] ?? []).length} aoFechar={fechar} />
        ) : (
          <Modal lateral titulo={aberta.nome} aoFechar={fechar}>
            <div className="space-y-6">
              <Notas a={aberta} />
              <AvaliacaoAnexos
                avaliacaoId={aberta.id}
                anexos={anexosPorAvaliacao[aberta.id] ?? []}
                resumo={aberta.resumoIa ?? null}
                resumoEm={aberta.resumoIaEm ?? null}
                podeResumir={podeResumir}
              />
            </div>
          </Modal>
        )
      ) : null}
    </div>
  );
}

function Contada({ texto, n }: { texto: string; n: number }) {
  return (
    <>
      {texto} <span className="font-mono text-xs tnum">{n}</span>
    </>
  );
}

/**
 * O endereço da calculadora já preenchida com o que se sabe da empresa.
 *
 * Só o id: o nome, o símbolo e os pressupostos do último estudo são lidos no
 * servidor a partir dele, e o estudo novo grava-se **nesta linha** em vez de
 * criar um segundo cartão. Ver o comentário em `VindoDoFunil`.
 */
function linkParaAvaliar(a: AvaliacaoNoFunil): string {
  return `/patrimonio/dcf?id=${encodeURIComponent(a.id)}`;
}

function dia(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("pt-PT", { timeZone: "UTC" });
}

/**
 * Devolve o foco aos três pontos antes de abrir a janela.
 *
 * A opção escolhida desaparece com o menu, e ao fechar a janela o browser não
 * tinha a quem devolver o foco: com teclado, voltava-se ao princípio da página.
 */
function focarBotaoDoMenu(opcao: HTMLElement) {
  opcao.closest(".menu")?.parentElement?.querySelector("button")?.focus();
}

function Cartao({
  a,
  anexos,
  abrir,
}: {
  a: AvaliacaoNoFunil;
  anexos: number;
  abrir: (tipo: Janela["tipo"]) => void;
}) {
  const falta = quantoFaltaDescer(a);
  const opcao = (tipo: Janela["tipo"], texto: string) => (
    <button
      type="button"
      className="menu-item"
      onClick={(e) => {
        focarBotaoDoMenu(e.currentTarget);
        abrir(tipo);
      }}
    >
      {texto}
    </button>
  );

  return (
    <li className="card min-w-0 p-4">
      <div className="flex items-start gap-2.5">
        <Emblema id={a.id} nome={a.nome} simbolo={a.simbolo} temLogo={Boolean(a.logoDomain)} />
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 text-sm font-medium leading-snug text-fg [overflow-wrap:anywhere]">
            {a.nome}
          </h3>
          <p className="mt-0.5 text-xs text-fg-faint [overflow-wrap:anywhere]">
            {a.simbolo ? <span className="font-mono">{a.simbolo}</span> : "sem símbolo"}
          </p>
        </div>
        <div className="-mr-2 -mt-1.5">
          <MenuDeLinha rotulo={`Ações de ${a.nome}`}>
            <Link href={linkParaAvaliar(a)} className="menu-item">
              {a.temEstudo ? "Rever o estudo" : "Avaliar"}
            </Link>
            {opcao("fase", "Mudar de fase")}
            {opcao("notas", "Notas e documentos")}
            {opcao("remover", "Remover")}
          </MenuDeLinha>
        </div>
      </div>

      {a.temEstudo && a.precoPonderadoCents !== null ? (
        <div className="mt-3">
          <p className="text-xs text-fg-muted">Compras até</p>
          <p className="font-display text-xl font-semibold tracking-tight tnum">
            <span className="dinheiro">{formatNaMoeda(a.precoPonderadoCents, a.moeda)}</span>
          </p>
          <p className="mt-0.5 text-xs leading-snug text-fg-muted">
            {a.precoNaAlturaCents !== null ? (
              <>
                Estava a <span className="dinheiro">{formatNaMoeda(a.precoNaAlturaCents, a.moeda)}</span>
                {a.dataDoEstudo ? <> a {dia(a.dataDoEstudo)}</> : null}.{" "}
                {falta !== null ? (
                  <>
                    Tinha de descer <strong className="font-medium text-fg">{pctTxt(falta)}</strong>.
                  </>
                ) : (
                  <>Já estava dentro do teu preço.</>
                )}
              </>
            ) : (
              <>
                Estudo{a.dataDoEstudo ? <> de {dia(a.dataDoEstudo)}</> : null} sem cotação registada.
              </>
            )}
          </p>
          {a.moeda ? null : (
            <button
              type="button"
              className="mt-1 inline-flex min-h-10 items-center text-xs text-warn underline underline-offset-2"
              onClick={() => abrir("moeda")}
            >
              Moeda por confirmar
            </button>
          )}
        </div>
      ) : (
        <p className="mt-3 text-xs leading-snug text-fg-muted">Apontada a {dia(a.data)}, por estudar.</p>
      )}

      {a.substituida ? (
        <p className="mt-2 text-xs leading-snug text-fg-muted">
          Há uma entrada mais recente desta empresa. Conta essa.
        </p>
      ) : a.envelhecida ? (
        <p className="mt-2 text-xs leading-snug text-warn">
          O estudo tem mais de seis meses. Revê-o antes de decidir com ele.
        </p>
      ) : null}

      {a.notas ? (
        <p className="mt-2 line-clamp-3 whitespace-pre-line text-xs leading-relaxed text-fg-muted">{a.notas}</p>
      ) : null}

      {anexos > 0 ? (
        <p className="mt-2 flex items-center gap-1 text-xs text-fg-faint">
          <Icone nome="ficheiro" tamanho={13} />
          {anexos === 1 ? "1 documento" : `${anexos} documentos`}
        </p>
      ) : null}

      {!a.temEstudo && !a.substituida && a.etapa !== "arquivada" ? (
        <Link
          href={linkParaAvaliar(a)}
          className="btn-secondary mt-3 w-full"
          aria-label={`Avaliar ${a.nome}`}
        >
          Avaliar
        </Link>
      ) : null}
    </li>
  );
}

/**
 * Corre uma ação e só dá a janela por fechada quando a lista já vem mudada.
 *
 * A ação acaba antes de os dados novos chegarem ao ecrã. Com a rede lenta a
 * janela fechava-se sobre o cartão antigo, e parecia que nada tinha acontecido.
 * O fecho e a atualização vão na mesma transição, e aparecem juntos.
 */
function useAcaoComLista() {
  const router = useRouter();
  const [pendente, comecar] = useTransition();
  const correr = (acao: () => Promise<void>, depois: () => void) =>
    comecar(async () => {
      await acao();
      startTransition(() => {
        router.refresh();
        depois();
      });
    });
  return { pendente, correr };
}

/** Uma fase por linha, com o que ela quer dizer: escolher já muda. */
function MudarDeFase({
  a,
  aoFechar,
  aoMudar,
}: {
  a: AvaliacaoNoFunil;
  aoFechar: () => void;
  aoMudar: (para: EtapaAvaliacao) => void;
}) {
  const { pendente, correr } = useAcaoComLista();
  return (
    <Modal titulo={`Em que fase está ${a.nome}?`} aoFechar={aoFechar}>
      <ul className="mt-3 space-y-1" aria-busy={pendente}>
        {ETAPAS.map((e) => {
          const atual = e === a.etapa;
          return (
            <li key={e}>
              <button
                type="button"
                disabled={pendente}
                aria-current={atual ? "true" : undefined}
                onClick={() => {
                  if (atual) return aoFechar();
                  const fd = new FormData();
                  fd.set("id", a.id);
                  fd.set("stage", e);
                  correr(
                    () => mudarEtapaAvaliacaoAction(fd),
                    () => {
                      aoMudar(e);
                      aoFechar();
                    },
                  );
                }}
                className={`flex w-full items-center justify-between gap-3 rounded-inner px-3 py-2.5 text-left transition-colors disabled:opacity-60 ${
                  atual ? "bg-marca/15" : "hover:bg-panel2"
                }`}
              >
                <span className="min-w-0">
                  <span className={`block text-sm font-medium ${atual ? "text-marca-tinta" : "text-fg"}`}>
                    {ETAPA_LABEL[e]}
                  </span>
                  <span className="block text-xs leading-snug text-fg-muted">{ETAPA_EXPLICACAO[e]}</span>
                </span>
                {atual ? <Icone nome="certo" tamanho={18} className="shrink-0 text-marca-tinta" /> : null}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="mt-3 flex justify-end">
        <button type="button" className="btn-ghost" onClick={aoFechar}>
          Cancelar
        </button>
      </div>
    </Modal>
  );
}

/** Os estudos antigos não guardaram a moeda. Só quem os fez sabe qual era. */
function ConfirmarMoeda({ a, aoFechar }: { a: AvaliacaoNoFunil; aoFechar: () => void }) {
  const [state, confirmar] = useFormState(confirmarMoedaAvaliacaoAction, vazio);
  const [moeda, setMoeda] = useState("");
  const fechar = useRef(aoFechar);
  fechar.current = aoFechar;
  useEffect(() => {
    if (state.ok) fechar.current();
  }, [state]);

  return (
    <Modal titulo={`Em que moeda está ${a.nome}?`} aoFechar={aoFechar}>
      <form action={confirmar} className="mt-2 space-y-4">
        <input type="hidden" name="id" value={a.id} />
        <p className="text-sm leading-relaxed text-fg-muted">
          Este estudo foi guardado sem moeda. Escolhe a da cotação: os números ficam como estão.
        </p>
        <div>
          <label className="label" htmlFor="moeda-do-estudo">
            Moeda
          </label>
          <EscolherMoeda id="moeda-do-estudo" nome="currency" valor={moeda} aoMudar={setMoeda} />
        </div>
        {state.error ? (
          <p role="alert" className="text-sm leading-snug text-debt">
            {state.error}
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={aoFechar}>
            Cancelar
          </button>
          <BotaoConfirmarMoeda desativado={!moeda} />
        </div>
      </form>
    </Modal>
  );
}

function BotaoConfirmarMoeda({ desativado }: { desativado: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-primary" disabled={pending || desativado}>
      {pending ? "A guardar…" : "Guardar"}
    </button>
  );
}

function Remover({ a, anexos, aoFechar }: { a: AvaliacaoNoFunil; anexos: number; aoFechar: () => void }) {
  const { pendente, correr } = useAcaoComLista();
  const leva = [
    ...(a.temEstudo ? ["o estudo"] : []),
    ...(a.notas ? ["as notas"] : []),
    ...(anexos > 0 ? ["os documentos"] : []),
  ];
  return (
    <Modal titulo={`Remover ${a.nome}?`} aoFechar={aoFechar}>
      <p className="mt-2 text-sm leading-relaxed text-fg-muted">
        {leva.length > 0
          ? `Apaga também ${leva.join(", ").replace(/, ([^,]*)$/, " e $1")}, e não se pode desfazer.`
          : "Não se pode desfazer."}{" "}
        Se só a puseste de lado, muda-a para &ldquo;{ETAPA_LABEL.arquivada}&rdquo; e fica o registo.
      </p>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" className="btn-ghost" onClick={aoFechar}>
          Cancelar
        </button>
        <button
          type="button"
          className="btn-secondary text-debt"
          disabled={pendente}
          onClick={() => {
            const fd = new FormData();
            fd.set("id", a.id);
            correr(() => apagarAvaliacaoAction(fd), aoFechar);
          }}
        >
          {pendente ? "A remover…" : "Remover"}
        </button>
      </div>
    </Modal>
  );
}

function BotaoGuardar() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-secondary" disabled={pending}>
      {pending ? "A guardar…" : "Guardar notas"}
    </button>
  );
}

function Notas({ a }: { a: AvaliacaoNoFunil }) {
  const [state, editar] = useFormState(editarAvaliacaoAction, vazio);

  return (
    <form action={editar} className="space-y-4">
      <input type="hidden" name="id" value={a.id} />

      <div>
        <label className="label" htmlFor={`notas-${a.id}`}>
          Notas
        </label>
        <textarea
          id={`notas-${a.id}`}
          name="notes"
          defaultValue={a.notas ?? ""}
          rows={5}
          placeholder="O que percebeste, o que falta confirmar, e o que rever nos próximos resultados."
          className="input min-h-[7rem] resize-y"
        />
      </div>

      <div>
        <label className="label" htmlFor={`sim-${a.id}`}>
          Símbolo na bolsa
        </label>
        <input
          id={`sim-${a.id}`}
          name="symbol"
          defaultValue={a.simbolo ?? ""}
          placeholder="googl.us"
          autoCapitalize="none"
          spellCheck={false}
          className="input font-mono"
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <BotaoGuardar />
        {state.error ? (
          <span role="alert" className="text-[0.8125rem] text-debt">
            {state.error}
          </span>
        ) : state.ok ? (
          <span role="status" className="text-[0.8125rem] text-fg-muted">{state.message}</span>
        ) : null}
      </div>
    </form>
  );
}

/**
 * O logo, com as iniciais por baixo.
 *
 * O logo vem da rota desta app e nunca do browser: um serviço de ícones que
 * recebesse o pedido ficava com a lista das empresas que alguém anda a estudar.
 * Se não houver, ficam as iniciais — que é sempre melhor do que um buraco.
 */
function Emblema({
  id,
  nome,
  simbolo,
  temLogo,
}: {
  id: string;
  nome: string;
  simbolo: string | null;
  temLogo: boolean;
}) {
  const { letters, hue } = monogramFor(simbolo, nome);
  return (
    <span
      aria-hidden
      className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-inner border border-hair text-[0.6875rem] font-medium"
      style={
        temLogo
          ? undefined
          : { backgroundColor: `hsl(${hue} 45% 22%)`, color: `hsl(${hue} 70% 82%)` }
      }
    >
      {temLogo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/api/logo/avaliacao/${id}`}
          alt=""
          width={36}
          height={36}
          className="h-full w-full object-contain p-1"
          loading="lazy"
        />
      ) : (
        letters
      )}
    </span>
  );
}
