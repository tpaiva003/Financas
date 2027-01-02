import { SECTIONS, moreLinks } from "./nav";

export interface Destino {
  href: string;
  label: string;
  /** Onde fica, ou que tipo de coisa é. */
  onde: string;
  /** Outras palavras por que alguém o pode procurar. */
  tambem?: string;
}

/** As coisas que se fazem, à frente das páginas onde se está. */
const ACOES: Destino[] = [
  { href: "/despesas/nova", label: "Nova despesa", onde: "Ação", tambem: "adicionar gasto registar" },
  { href: "/acertos", label: "Acertar contas", onde: "Ação", tambem: "pagar mbway transferencia liquidar" },
  { href: "/importar", label: "Importar extrato do banco", onde: "Ação", tambem: "csv excel ficheiro" },
  { href: "/patrimonio/importar", label: "Importar da corretora", onde: "Ação", tambem: "degiro acoes ficheiro" },
  { href: "/ambiente", label: "Convidar pessoa", onde: "Ação", tambem: "participante membro" },
  { href: "/ambientes/novo", label: "Novo ambiente", onde: "Ação", tambem: "grupo casa viagem" },
  { href: "/saldo", label: "Como é composto o saldo", onde: "Saldo", tambem: "contas detalhe" },
];

const PALAVRAS: Record<string, string> = {
  "/dashboard": "inicio quanto devo",
  "/despesas": "lista gastos movimentos",
  "/rendimentos": "ordenado salario receber",
  "/recorrentes": "renda subscricoes mensal",
  "/relatorios": "relatorios analise gastos",
  "/relatorios/patrimonio": "investimentos rentabilidade",
  "/patrimonio/ativos": "acoes contas imoveis investimentos",
  "/patrimonio/dividas": "credito emprestimo habitacao",
  "/patrimonio/fire": "independencia financeira reforma",
  "/patrimonio/dcf": "empresa preco justo",
  "/ambiente": "definicoes pessoas categorias",
};

/** Tudo o que se pode procurar, por esta ordem. */
export function destinos(options: { isAdmin: boolean }): Destino[] {
  const paginas = SECTIONS.flatMap((s) =>
    (s.children ?? [s]).map((c) => ({
      href: c.href,
      label: c.label === "Resumo" ? `${s.label}: resumo` : c.label,
      onde: s.label,
      tambem: PALAVRAS[c.href],
    })),
  );
  const resto = moreLinks(options).map((l) => ({
    href: l.href,
    label: l.label,
    onde: "Mais",
    tambem: PALAVRAS[l.href],
  }));
  return [...ACOES, ...paginas, ...resto];
}

/** Sem acentos nem maiúsculas: "divida" encontra "Dívidas". */
function simples(s: string): string {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/**
 * Os destinos que têm todas as palavras escritas.
 *
 * Primeiro os que começam pelo que se escreveu, depois os que o têm no nome, e
 * só no fim os que lá chegam pelas outras palavras.
 */
export function procurar(lista: Destino[], texto: string): Destino[] {
  const termo = simples(texto).trim();
  if (!termo) return lista;
  const palavras = termo.split(/\s+/);
  const peso = (d: Destino): number => {
    const nome = simples(d.label);
    if (!palavras.every((p) => `${nome} ${simples(`${d.onde} ${d.tambem ?? ""}`)}`.includes(p))) return -1;
    if (nome.startsWith(termo)) return 0;
    return palavras.every((p) => nome.includes(p)) ? 1 : 2;
  };
  return lista
    .map((d) => ({ d, n: peso(d) }))
    .filter((x) => x.n >= 0)
    .sort((a, b) => a.n - b.n)
    .map((x) => x.d);
}
