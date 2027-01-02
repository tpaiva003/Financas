/**
 * Os ícones de traço da app, num sítio só.
 *
 * Estavam desenhados dentro do layout e serviam só a barra de baixo. Com a
 * barra lateral a usar os mesmos, duas cópias acabavam por divergir, e a mesma
 * secção passava a ter dois sinais diferentes conforme o aparelho.
 */

const CAMINHOS = {
  saldo: "M12 3v18M5 7l7-3 7 3M5 7l-2 5a3 3 0 0 0 6 0L7 7M19 7l-2 5a3 3 0 0 0 6 0l-2-5",
  movimentos: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
  analise: "M3 3v18h18M8 16v-5M13 16V7M18 16v-8",
  patrimonio:
    "M3 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v1M3 7v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3M21 14h-4a2 2 0 0 1 0-4h4z",
  mais: "M12 5v14M5 12h14",
  procurar: "M21 21l-4.3-4.3M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z",
  pessoas:
    "M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-6A3.5 3.5 0 0 0 3 18.5V20M9.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M21 20v-1.5a3.5 3.5 0 0 0-2.6-3.4M15.5 4.1a3.5 3.5 0 0 1 0 6.8",
  ajuda: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M9.6 9.2a2.5 2.5 0 0 1 4.9.7c0 1.6-2.5 2.2-2.5 3.6M12 16.8h.01",
  mensagens: "M4 5h16v12H8.5L4 20.5z",
  plataforma: "M4 5h16v11H4zM9 20h6M12 16v4",
  sair: "M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10",
  tres: "M5 12h.01M12 12h.01M19 12h.01",
  seta: "M9 6l6 6-6 6",
  baixo: "M6 9l6 6 6-6",
  fechar: "M18 6L6 18M6 6l12 12",
  filtros: "M4 7h10M18 7h2M4 17h2M10 17h10M16 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M8 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5",
  ficheiro: "M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3",
  repetir: "M17 2l4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v2a4 4 0 0 1-4 4H3",
  certo: "M5 12.5l4.5 4.5L19 7.5",
  alvo: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8M12 12h.01",
} as const;

export type NomeDeIcone = keyof typeof CAMINHOS;

export function Icone({
  nome,
  tamanho = 20,
  className,
}: {
  nome: NomeDeIcone;
  tamanho?: number;
  className?: string;
}) {
  return (
    <svg
      width={tamanho}
      height={tamanho}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={nome === "tres" ? 2.6 : 1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d={CAMINHOS[nome]} />
    </svg>
  );
}

/** O ícone de cada secção, pela morada dela. */
export const ICONE_DA_SECCAO: Record<string, NomeDeIcone> = {
  "/dashboard": "saldo",
  "/despesas": "movimentos",
  "/relatorios": "analise",
  "/patrimonio": "patrimonio",
  "/ambiente": "pessoas",
  "/ajuda": "ajuda",
  "/mensagens": "mensagens",
  "/plataforma": "plataforma",
};
