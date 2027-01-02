"use client";

import {
  createContext,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/Modal";
import { Icone } from "@/components/ui/Icones";
import { SEM_FILTROS, esteMes, moradaDaLista, quantosFiltros, type Filtros } from "@/lib/despesas-lista";
import { quantos } from "@/lib/texto";

interface Opt {
  id: string;
  name: string;
}

interface Contexto {
  f: Filtros;
  mudar: (m: Partial<Filtros>) => void;
  aCarregar: boolean;
  categorias: Opt[];
  pessoas: Opt[];
  hoje: string;
  resultados: number;
}

const Ctx = createContext<Contexto | null>(null);
function useFiltros(): Contexto {
  const c = useContext(Ctx);
  if (!c) throw new Error("Os filtros vivem dentro de <ExpensesFilter>.");
  return c;
}

/**
 * Os filtros da lista, partilhados pela barra de cima e pelo painel do lado.
 *
 * No computador os dois estão à vista ao mesmo tempo: com um estado para cada
 * um, mexer num apagava o que o outro tinha.
 */
export function ExpensesFilter({
  atual,
  categorias,
  pessoas,
  hoje,
  resultados,
  children,
}: {
  atual: Filtros;
  categorias: Opt[];
  pessoas: Opt[];
  hoje: string;
  resultados: number;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [aCarregar, comecar] = useTransition();
  const [f, setF] = useState(atual);
  const ultimo = useRef(atual);
  const espera = useRef<ReturnType<typeof setTimeout>>();

  // O endereço também muda por fora: voltar atrás, ou uma categoria do resumo.
  const chegou = JSON.stringify(atual);
  useEffect(() => {
    if (aCarregar || espera.current) return;
    const lido = JSON.parse(chegou) as Filtros;
    ultimo.current = lido;
    setF(lido);
  }, [chegou, aCarregar]);

  useEffect(() => () => clearTimeout(espera.current), []);

  const valor = useMemo<Contexto>(() => {
    // Aplica-se ao vivo, sem botão. As escolhas vão depressa; o TEXTO espera
    // mais: cada aplicação é um render do servidor a ler as despesas todas, e a
    // 250 ms escrever "continente" custava quatro renders pelo caminho.
    const mudar = (m: Partial<Filtros>) => {
      ultimo.current = { ...ultimo.current, ...m };
      setF(ultimo.current);
      clearTimeout(espera.current);
      espera.current = setTimeout(
        () => {
          espera.current = undefined;
          comecar(() => router.replace(moradaDaLista(ultimo.current), { scroll: false }));
        },
        "q" in m && m.q ? 550 : 120,
      );
    };
    return { f, mudar, aCarregar, categorias, pessoas, hoje, resultados };
  }, [f, aCarregar, categorias, pessoas, hoje, resultados, router]);

  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

/**
 * Um botão e não uma ligação: assim também anula o que se acabou de escrever e
 * ainda não chegou ao endereço, que de outra forma voltava logo a seguir.
 */
export function LimparFiltros({ className, texto = "Limpar" }: { className: string; texto?: string }) {
  const { mudar } = useFiltros();
  return (
    <button type="button" className={className} onClick={() => mudar(SEM_FILTROS)}>
      {texto}
    </button>
  );
}

/** A procura, as escolhas rápidas e o botão para o resto. */
export function BarraDeFiltros() {
  const { f, mudar, aCarregar, categorias, pessoas, hoje, resultados } = useFiltros();
  const [aberta, setAberta] = useState(false);
  const id = useId();

  const mes = esteMes(hoje);
  const noMes = f.from === mes.from && f.to === mes.to;
  // A procura já se vê na caixa: contá-la no botão mandava à folha procurar o
  // que lá não está.
  const ativos = quantosFiltros({ ...f, q: "" });

  const rapidas: { nome: string; ativa: boolean; liga: Partial<Filtros>; desliga: Partial<Filtros> }[] = [
    { nome: "Este mês", ativa: noMes, liga: mes, desliga: { from: "", to: "" } },
    {
      nome: "Por liquidar",
      ativa: f.liquidadas === "nao",
      liga: { liquidadas: "nao" },
      desliga: { liquidadas: "" },
    },
    { nome: "Partilhadas", ativa: f.kind === "shared", liga: { kind: "shared" }, desliga: { kind: "" } },
    { nome: "Pessoais", ativa: f.kind === "personal", liga: { kind: "personal" }, desliga: { kind: "" } },
  ];

  // O que está a cortar a lista e não se vê nas pastilhas.
  const escondidos: { nome: string; tira: Partial<Filtros> }[] = [];
  if (f.categoryId) {
    const nome = categorias.find((c) => c.id === f.categoryId)?.name ?? "Categoria";
    escondidos.push({ nome, tira: { categoryId: "" } });
  }
  if (f.payerId) {
    const nome = pessoas.find((p) => p.id === f.payerId)?.name ?? "outra pessoa";
    escondidos.push({ nome: `Pagou ${nome}`, tira: { payerId: "" } });
  }
  if ((f.from || f.to) && !noMes) {
    const nome =
      f.from && f.to
        ? `${diaCurto(f.from)} a ${diaCurto(f.to)}`
        : f.from
          ? `Desde ${diaCurto(f.from)}`
          : `Até ${diaCurto(f.to)}`;
    escondidos.push({ nome, tira: { from: "", to: "" } });
  }
  if (f.liquidadas === "so") escondidos.push({ nome: "Já liquidadas", tira: { liquidadas: "" } });
  if (f.status) escondidos.push({ nome: "Por confirmar", tira: { status: "" } });

  return (
    <div role="search" aria-label="Filtrar despesas" aria-busy={aCarregar}>
      <div className="flex items-center gap-2 apertado:flex-wrap">
        <div className="relative min-w-0 flex-1 apertado:basis-full">
          <label className="sr-only" htmlFor={id}>
            Procurar despesas pela descrição
          </label>
          <Icone
            nome="procurar"
            tamanho={18}
            className={`pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 ${
              aCarregar ? "animate-pulse text-marca-tinta" : "text-fg-muted"
            }`}
          />
          <input
            id={id}
            type="search"
            enterKeyHint="search"
            value={f.q}
            onChange={(e) => mudar({ q: e.target.value })}
            placeholder="Procurar despesa"
            autoComplete="off"
            className="input pl-10"
          />
        </div>
        <button
          type="button"
          onClick={() => setAberta(true)}
          aria-haspopup="dialog"
          className="btn-secondary shrink-0 px-3.5 xl:hidden"
        >
          <Icone nome="filtros" tamanho={18} />
          Filtros
          {ativos > 0 ? (
            <span className="grid h-5 min-w-5 place-items-center rounded-full bg-marca px-1 text-xs font-semibold leading-none text-white">
              {ativos}
              <span className="sr-only"> ativos</span>
            </span>
          ) : null}
        </button>
      </div>

      <div className="scroll-x faixa-esbatida mt-1.5 flex items-center gap-1.5">
        {rapidas.map((r) => (
          <button
            key={r.nome}
            type="button"
            aria-pressed={r.ativa}
            onClick={() => mudar(r.ativa ? r.desliga : r.liga)}
            className={`pastilha min-h-[2.5rem] ${
              r.ativa ? "pastilha-ativa ring-1 ring-inset ring-marca-tinta/40" : "ring-1 ring-inset ring-hair"
            }`}
          >
            {r.nome}
          </button>
        ))}
      </div>

      {escondidos.length > 0 ? (
        <div className="mt-1 flex flex-wrap gap-1.5">
          {escondidos.map((e) => (
            <button
              key={e.nome}
              type="button"
              aria-label={`Tirar o filtro ${e.nome}`}
              onClick={() => mudar(e.tira)}
              className="pastilha pastilha-ativa min-h-[2.5rem] max-w-full"
            >
              <span className="truncate">{e.nome}</span>
              <Icone nome="fechar" tamanho={14} className="shrink-0" />
            </button>
          ))}
        </div>
      ) : null}

      {aberta ? (
        <Modal lateral titulo="Filtros" aoFechar={() => setAberta(false)}>
          <CamposDeFiltros />
          <div className="mt-6 flex gap-2">
            <button
              type="button"
              className="btn-secondary"
              disabled={quantosFiltros(f) === 0}
              onClick={() => mudar(SEM_FILTROS)}
            >
              Limpar
            </button>
            <button type="button" className="btn-primary flex-1" onClick={() => setAberta(false)}>
              {aCarregar ? "A procurar…" : `Ver ${quantos(resultados, "despesa")}`}
            </button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}

function diaCurto(iso: string): string {
  return new Date(iso).toLocaleDateString("pt-PT", { dateStyle: "short", timeZone: "UTC" });
}

/** Os campos todos. Na folha do telemóvel e, no computador, sempre à vista. */
export function CamposDeFiltros() {
  const { f, mudar, categorias, pessoas } = useFiltros();
  const id = useId();
  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="col-span-2">
        <label className="label" htmlFor={`${id}-cat`}>Categoria</label>
        <select
          id={`${id}-cat`}
          value={f.categoryId}
          onChange={(e) => mudar({ categoryId: e.target.value })}
          className="select"
        >
          <option value="">Todas</option>
          {categorias.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </div>
      <div className="col-span-2">
        <label className="label" htmlFor={`${id}-quem`}>Quem pagou</label>
        <select
          id={`${id}-quem`}
          value={f.payerId}
          onChange={(e) => mudar({ payerId: e.target.value })}
          className="select"
        >
          <option value="">Qualquer pessoa</option>
          {pessoas.map((m) => (
            <option key={m.id} value={m.id}>{m.name}</option>
          ))}
        </select>
      </div>
      <div className="apertado:col-span-2">
        <label className="label" htmlFor={`${id}-tipo`}>Tipo</label>
        <select
          id={`${id}-tipo`}
          value={f.kind}
          onChange={(e) => mudar({ kind: e.target.value as Filtros["kind"] })}
          className="select"
        >
          <option value="">Todas</option>
          <option value="shared">Partilhadas</option>
          <option value="personal">Pessoais</option>
        </select>
      </div>
      <div className="apertado:col-span-2">
        <label className="label" htmlFor={`${id}-liq`}>Acerto</label>
        <select
          id={`${id}-liq`}
          value={f.liquidadas}
          onChange={(e) => mudar({ liquidadas: e.target.value as Filtros["liquidadas"] })}
          className="select"
        >
          <option value="">Todas</option>
          <option value="nao">Por liquidar</option>
          <option value="so">Já liquidadas</option>
        </select>
      </div>
      <div className="col-span-2 sm:col-span-1">
        <label className="label" htmlFor={`${id}-de`}>De</label>
        <input
          id={`${id}-de`}
          type="date"
          value={f.from}
          max={f.to || undefined}
          onChange={(e) => mudar({ from: e.target.value })}
          className="input"
        />
      </div>
      <div className="col-span-2 sm:col-span-1">
        <label className="label" htmlFor={`${id}-ate`}>Até</label>
        <input
          id={`${id}-ate`}
          type="date"
          value={f.to}
          min={f.from || undefined}
          onChange={(e) => mudar({ to: e.target.value })}
          className="input"
        />
      </div>
    </div>
  );
}
