import { hojeEmPortugal } from "@/lib/domain";
import { getSpaceContext } from "@/lib/space";
import { getRepository } from "@/lib/data";
import { Cabecalho } from "@/components/ui/Cabecalho";
import { VoltarAsDespesas } from "@/components/VoltarAsDespesas";
import { AddExpenseForm } from "@/components/AddExpenseForm";
import { reciboExtractAvailable } from "@/lib/services/ia-disponivel";

export const metadata = { title: "Nova despesa · Rachar" };
export const dynamic = "force-dynamic";

export default async function NovaDespesaPage() {
  const ctx = await getSpaceContext();
  const repo = getRepository();
  const [categories, recent] = await Promise.all([
    repo.listCategories(ctx.space.id),
    repo.listExpenses({ spaceId: ctx.space.id, viewerId: ctx.viewerMemberId }),
  ]);
  const today = hojeEmPortugal();

  // Descrições já usadas neste ambiente, para sugestão (distintas, mais recentes).
  const descriptions = Array.from(
    new Set(recent.map((e) => e.description.trim()).filter(Boolean)),
  ).slice(0, 50);

  const isSubmitter = ctx.viewerRole === "submitter";
  // O pagador/divisão são sempre entre os participantes plenos.
  const fullMembers = ctx.fullMembers.map((m) => ({
    id: m.id,
    name: m.name,
    desde: m.participatesFrom ?? null,
  }));
  const defaultPayer = isSubmitter
    ? fullMembers[0]?.id ?? ctx.viewerMemberId
    : ctx.viewerMemberId;

  return (
    <div className="estreito space-y-4">
      <Cabecalho
        voltar={<VoltarAsDespesas />}
        titulo="Nova despesa"
        frase={
          isSubmitter
            ? "Fica à espera de aprovação, e só depois entra no saldo."
            : undefined
        }
      />

      <AddExpenseForm
        categories={categories}
        members={fullMembers}
        currentMemberId={defaultPayer}
        today={today}
        descriptions={descriptions}
        isSubmitter={isSubmitter}
        leituraDeRecibo={reciboExtractAvailable()}
      />
    </div>
  );
}
