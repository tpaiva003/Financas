import Link from "next/link";
import { redirect } from "next/navigation";
import { getSpaceContext } from "@/lib/space";
import { getRepository } from "@/lib/data";
import { formatCents, palavrasDoMontante, quotasDaDespesa } from "@/lib/domain";
import { quemDivide } from "@/lib/services/balance-service";
import { quantos } from "@/lib/texto";
import { DecidirPedido } from "@/components/DecidirPedido";
import { VoltarAsDespesas } from "@/components/VoltarAsDespesas";
import { Avatar } from "@/components/ui/Avatar";
import { Cabecalho } from "@/components/ui/Cabecalho";
import { Vazio } from "@/components/ui/Vazio";

export const metadata = { title: "Aprovações · Rachar" };
export const dynamic = "force-dynamic";

export default async function AprovacoesPage() {
  const ctx = await getSpaceContext();
  // Só membros plenos aprovam.
  if (ctx.viewerRole === "submitter") redirect("/despesas");

  const repo = getRepository();
  const [expenses, categories] = await Promise.all([
    repo.listExpenses({ spaceId: ctx.space.id, viewerId: ctx.viewerMemberId }),
    repo.listCategories(ctx.space.id),
  ]);
  const pending = expenses
    .filter((e) => e.approvalStatus === "pending")
    .sort((a, b) => (a.transactionDate < b.transactionDate ? 1 : -1));

  const nameOf = (id?: string | null) =>
    id ? ctx.members.find((m) => m.id === id)?.name ?? id : "alguém que já saiu";
  const catName = (id?: string | null) =>
    categories.find((c) => c.id === id)?.name ?? "Sem categoria";

  const { users, participatesFrom } = quemDivide(ctx.members);

  return (
    <div className="estreito space-y-5">
      <Cabecalho
        voltar={<VoltarAsDespesas />}
        titulo="Aprovações"
        frase={
          pending.length > 0
            ? `${quantos(pending.length, "despesa")} à espera de decisão. Só as aprovadas entram no saldo.`
            : undefined
        }
      />

      {pending.length === 0 ? (
        <Vazio
          icone="certo"
          titulo="Nada à espera de aprovação"
          acao={<Link href="/ambiente" className="btn-secondary">Ver as pessoas do ambiente</Link>}
        >
          Aqui aparecem as despesas enviadas por quem só pode submeter. Ficam fora do saldo até
          alguém com acesso completo as aprovar.
        </Vazio>
      ) : (
        <ul className="space-y-3">
          {pending.map((e) => {
            const quem = nameOf(e.submittedBy);
            const parte = users.length > 1 ? quotasDaDespesa(e, users, participatesFrom)[ctx.viewerMemberId] : undefined;
            return (
              <li key={e.id} className="card p-5">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="min-w-0 text-base font-medium leading-snug text-fg">{e.description}</h2>
                  <span className="dinheiro shrink-0 font-mono text-base font-medium tnum text-fg">
                    {formatCents(e.amountCents, e.currency)}
                  </span>
                </div>
                <div className="mt-1 flex items-start justify-between gap-3 text-[0.8125rem] text-fg-muted">
                  <p className="min-w-0">
                    {new Date(e.transactionDate).toLocaleDateString("pt-PT", {
                      dateStyle: "medium",
                      timeZone: "UTC",
                    })}{" "}
                    · {catName(e.categoryId)} · {palavrasDoMontante(e.amountCents).quemMoveu.toLowerCase()}:{" "}
                    {nameOf(e.payerId)}
                  </p>
                  {parte !== undefined ? (
                    <span className="shrink-0 whitespace-nowrap">
                      tua parte <span className="dinheiro font-mono tnum">{formatCents(parte, e.currency)}</span>
                    </span>
                  ) : null}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-fg">
                  <span className="flex min-w-0 items-center gap-2">
                    <Avatar id={e.submittedBy ?? "-"} nome={quem} className="h-6 w-6 text-[0.75rem]" />
                    <span className="min-w-0">Enviada por {quem}</span>
                  </span>
                  {e.receiptPath ? (
                    <a
                      href={`/api/receipt/${e.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-[2.5rem] items-center font-medium text-marca-tinta hover:underline"
                    >
                      Ver recibo ↗
                    </a>
                  ) : null}
                </div>
                <DecidirPedido id={e.id} descricao={e.description} quem={quem} />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
