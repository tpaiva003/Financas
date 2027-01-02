/**
 * A pessoa, numa letra e numa cor que é sempre a mesma.
 *
 * Numa lista partilhada, "quem pagou" é a pergunta de cada linha. Com a letra à
 * esquerda responde-se sem ler. As cores ficam longe do verde e do vermelho,
 * que aqui dizem quem recebe e quem deve.
 */
const TONS = [
  "bg-[#1e5fa8] text-white",
  "bg-[#7a5195] text-white",
  "bg-[#8a5a14] text-white",
  "bg-[#0f6f78] text-white",
  "bg-[#9a3f6f] text-white",
  "bg-[#4f5b93] text-white",
];

export function tomDaPessoa(id: string): string {
  let soma = 0;
  for (const c of id) soma = (soma * 31 + c.charCodeAt(0)) >>> 0;
  return TONS[soma % TONS.length]!;
}

export function Avatar({
  id,
  nome,
  className = "h-8 w-8 text-[0.8125rem]",
}: {
  id: string;
  nome: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-full font-medium ${tomDaPessoa(id)} ${className}`}
    >
      {nome.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}
