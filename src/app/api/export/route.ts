import { hojeEmPortugal } from "@/lib/domain";
import { getSpaceContext } from "@/lib/space";
import { getRepository } from "@/lib/data";

export const dynamic = "force-dynamic";

function cell(value: string): string {
  const v = value ?? "";
  if (/[",\r\n]/.test(v)) return `"${v.replace(/"/g, '""')}"`;
  return v;
}

/**
 * Texto escrito por pessoas, que uma folha de cálculo não pode ler como conta.
 *
 * O Excel executa uma célula que comece por um destes sinais. O apóstrofo à
 * frente é a forma dele de dizer "isto é texto". Só nas colunas de texto: num
 * valor, o menos à frente é um valor negativo e fica como está.
 */
function texto(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

export async function GET() {
  const ctx = await getSpaceContext();
  const repo = getRepository();
  const [expenses, categories] = await Promise.all([
    repo.listExpenses({ spaceId: ctx.space.id, viewerId: ctx.viewerMemberId }),
    repo.listCategories(ctx.space.id),
  ]);

  const catName = (id?: string | null) => categories.find((c) => c.id === id)?.name ?? "";
  const memberName = (id: string) => ctx.members.find((m) => m.id === id)?.name ?? id;

  const header = ["Data", "Descrição", "Categoria", "Quem pagou", "Tipo", "Divisão", "Valor (EUR)"];
  const lines = [header.map(cell).join(",")];

  for (const e of expenses) {
    const split =
      e.split.type === "PERCENT"
        ? Object.values(e.split.weights ?? {}).map((v) => `${v}%`).join("/")
        : e.split.type === "EQUAL"
          ? "50/50"
          : e.split.type.toLowerCase();
    lines.push(
      [
        e.transactionDate,
        texto(e.description),
        texto(catName(e.categoryId)),
        texto(memberName(e.payerId)),
        e.kind === "shared" ? "Partilhada" : "Pessoal",
        e.kind === "shared" ? split : "",
        (e.amountCents / 100).toFixed(2).replace(".", ","),
      ]
        .map(cell)
        .join(","),
    );
  }

  // BOM para o Excel reconhecer UTF-8.
  const csv = "﻿" + lines.join("\r\n");
  const date = hojeEmPortugal();

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="financas-${ctx.space.id}-${date}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
