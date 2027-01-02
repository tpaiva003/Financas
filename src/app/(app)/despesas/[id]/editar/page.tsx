import { redirect } from "next/navigation";
import { getSpaceContext } from "@/lib/space";
import { getRepository } from "@/lib/data";
import { AvisoDoRecibo } from "@/components/AvisoDoRecibo";
import { Cabecalho } from "@/components/ui/Cabecalho";
import { VoltarAsDespesas } from "@/components/VoltarAsDespesas";
import { centsParaCampo, divisaoSemCampo } from "@/lib/despesa-formulario";
import { hojeEmPortugal } from "@/lib/domain";
import { EditExpenseForm } from "@/components/EditExpenseForm";

export const metadata = { title: "Editar despesa · Rachar" };
export const dynamic = "force-dynamic";

export default async function EditarDespesaPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams?: { aviso?: string | string[] };
}) {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") redirect("/despesas");
  const repo = getRepository();
  const [expense, categories] = await Promise.all([
    repo.getExpense(params.id, ctx.space.id, ctx.viewerMemberId),
    repo.listCategories(ctx.space.id),
  ]);
  if (!expense) redirect("/despesas");
  const memberIds = ctx.fullMembers.map((m) => m.id);

  // Deteta divisão "só de uma pessoa": PERCENT em que um membro tem 100% e os restantes 0%.
  let splitType: "EQUAL" | "PERCENT" | "SOLE" = expense.split.type === "PERCENT" ? "PERCENT" : "EQUAL";
  let soleId = memberIds[0] ?? "";
  if (expense.split.type === "PERCENT") {
    const weights = expense.split.weights ?? {};
    const at100 = memberIds.filter((id) => (weights[id] ?? 0) === 100);
    const rest = memberIds.filter((id) => (weights[id] ?? 0) !== 100);
    if (at100.length === 1 && rest.every((id) => (weights[id] ?? 0) === 0)) {
      splitType = "SOLE";
      soleId = at100[0]!;
    }
  }

  const semCampo = expense.kind === "shared" && divisaoSemCampo(expense.split, memberIds);

  const percentA =
    expense.split.type === "PERCENT"
      ? (expense.split.weights?.[ctx.fullMembers[0]?.id ?? ""] ?? 50)
      : 50;

  return (
    <div className="estreito space-y-4">
      <Cabecalho
        voltar={<VoltarAsDespesas />}
        titulo="Editar despesa"
        frase={expense.settledAt ? "Já foi liquidada num acerto." : undefined}
      />

      <AvisoDoRecibo
        codigo={searchParams?.aviso}
        vez={Date.now()}
        saida={
          expense.receiptPath
            ? "O recibo anterior continua guardado. Escolhe o novo outra vez em baixo e guarda."
            : "Escolhe-o outra vez em baixo e guarda."
        }
      />

      <EditExpenseForm
        id={expense.id}
        hasReceipt={Boolean(expense.receiptPath)}
        categories={categories}
        hoje={hojeEmPortugal()}
        divisaoGravada={semCampo ? expense.split : undefined}
        members={ctx.fullMembers.map((m) => ({
          id: m.id,
          name: m.name,
          desde: m.participatesFrom ?? null,
        }))}
        initial={{
          description: expense.description,
          amount: centsParaCampo(expense.amountCents),
          transactionDate: expense.transactionDate,
          categoryId: expense.categoryId ?? "",
          payerId: expense.payerId,
          kind: expense.kind,
          splitType: semCampo ? "KEEP" : splitType,
          soleId,
          percentA,
          visibleToPartner: expense.visibleToPartner ?? false,
        }}
      />
    </div>
  );
}
