import Link from "next/link";

export function VoltarAsDespesas() {
  return (
    <Link
      href="/despesas"
      className="-my-2 inline-flex min-h-[2.5rem] items-center gap-1 transition-colors hover:text-fg"
    >
      <span aria-hidden>←</span> Despesas
    </Link>
  );
}
