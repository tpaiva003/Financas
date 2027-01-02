import Link from "next/link";
import { redirect } from "next/navigation";
import { getSpaceContext } from "@/lib/space";
import { getSpaceBalance } from "@/lib/services/balance-service";
import { getRepository } from "@/lib/data";
import { lerImportacoes } from "@/lib/data/leituras";
import { generateDueRecurring } from "@/lib/services/recurring-service";
import { getAllReminders, pendingReminders } from "@/lib/services/reminder-service";
import {
  diaEmPortugal,
  hojeEmPortugal,
  formatCents,
  streakDeRegistos,
  type Transfer,
} from "@/lib/domain";
import { gastoDoMes } from "@/lib/domain/gasto-do-mes";
import { quantos } from "@/lib/texto";
import { ExpenseRow } from "@/components/ExpenseRow";
import { OnboardingCard } from "@/components/OnboardingCard";
import { GastoDoMes } from "@/components/GastoDoMes";
import { InstallPrompt } from "@/components/InstallPrompt";
import { MovimentosEmFalta } from "@/components/MovimentosEmFalta";
import { Avatar } from "@/components/ui/Avatar";
import { Icone, type NomeDeIcone } from "@/components/ui/Icones";
import { Vazio } from "@/components/ui/Vazio";
import { investimentosSemMovimentos } from "@/lib/services/movimentos-em-falta";
import { buildOnboarding } from "@/lib/domain";
import { cookies } from "next/headers";

export const metadata = { title: "Saldo · Rachar" };
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") redirect("/despesas");
  const repo = getRepository();
  const nameOf = (id: string) => ctx.members.find((m) => m.id === id)?.name ?? id;

  // Gera ocorrências de recorrentes em atraso (idempotente, tolerante a
  // falhas). ANTES das leituras, de propósito: as despesas geradas têm de
  // aparecer nas listas deste mesmo render — mas as leituras que não dependem
  // dela (importações, rendimentos, lembretes) arrancam em paralelo.
  const [
    [{ transfers }, recent, categories],
    batches,
    income,
    todosLembretes,
    semMovimentos,
  ] =
    await Promise.all([
      (async () => {
        await generateDueRecurring(ctx.space.id);
        return Promise.all([
          getSpaceBalance(ctx.space.id, ctx.fullMembers, ctx.viewerMemberId),
          repo.listExpenses({ spaceId: ctx.space.id, viewerId: ctx.viewerMemberId }),
          repo.listCategories(ctx.space.id),
        ]);
      })(),
      lerImportacoes(ctx.space.id).catch(() => []),
      repo.listIncome(ctx.space.id).catch(() => []),
      getAllReminders(ctx.spaces.map((s) => ({ id: s.id, name: s.name }))),
      /**
       * Investimentos antigos à espera da compra que lhes deu origem.
       *
       * Vai no mesmo lote das outras: em paralelo não acrescenta latência
       * nenhuma, e a resposta é quase sempre uma lista vazia. É a leitura mais
       * leve que responde à pergunta — os ids dos bens COM movimentos, e não
       * os movimentos todos.
       */
      investimentosSemMovimentos(ctx.space.id).catch(() => []),
    ]);

  const pending = recent.filter((e) => e.status === "pending");
  const pendingApprovals = recent.filter((e) => e.approvalStatus === "pending");
  // Depois de fechar o período, as liquidadas saem daqui: o objetivo do fecho é
  // precisamente reduzir o ruído. Continuam em Despesas, marcadas.
  const confirmed = recent
    .filter((e) => e.status === "confirmed" && !e.settledAt)
    .slice(0, 6);
  const settledCount = recent.filter((e) => e.settledAt).length;
  const categoryName = (id?: string | null) =>
    categories.find((c) => c.id === id)?.name ?? "Sem categoria";
  // O ícone vem da categoria: as criadas em cada ambiente têm o seu.
  const categoryIcon = (id?: string | null) => categories.find((c) => c.id === id)?.icon ?? null;

  // Primeiros passos: completam-se sozinhos a partir dos dados, e podem ser
  // dispensados por quem já sabe o que anda a fazer.
  const dispensado = cookies().get("rachar_onboarding")?.value === "off";
  const onboarding = dispensado
    ? null
    : buildOnboarding({
        expenseCount: recent.filter((e) => !e.deletedAt).length,
        memberCount: ctx.members.length,
        importCount: batches.length,
        incomeCount: income.length,
      });

  // Lembretes de importação: o aviso visual de que há extratos por trazer.
  const dueImports = pendingReminders(todosLembretes).filter(
    (r) => r.status.state !== "never",
  );

  /**
   * O streak: dias seguidos com registo FEITO pela própria pessoa (dia do
   * `createdAt`, a mesma régua da "última atividade" — um import conta como o
   * dia em que foi feito, não como trinta). Deriva das despesas que já estão
   * carregadas: sem tabela nova, sem pedido a mais.
   */
  const hojeISO = hojeEmPortugal();
  const streak = streakDeRegistos(
    recent
      .filter((e) => e.createdBy === ctx.user.id)
      .flatMap((e) => (e.createdAt ? [diaEmPortugal(e.createdAt)] : [])),
    hojeISO,
  );

  // "Registaste" = foste tu a meter os dados na app, tenha pago quem tenha pago.
  // Responde a "quando é que atualizei isto pela última vez", por isso o que se
  // mostra é o DIA DO REGISTO, não a data da despesa.
  const ultimoRegisto = recent
    .filter((e) => e.createdBy === ctx.user.id && e.createdAt)
    .map((e) => diaEmPortugal(e.createdAt!))
    .sort()
    .at(-1);

  const porTratar: ItemPorTratar[] = [];
  if (pendingApprovals.length > 0) {
    porTratar.push({
      href: "/aprovacoes",
      icone: "certo",
      titulo: `${quantos(pendingApprovals.length, "despesa")} por aprovar`,
      detalhe: "Só contam para o saldo depois de aprovadas.",
    });
  }
  if (pending.length > 0) {
    porTratar.push({
      href: "/recorrentes",
      icone: "repetir",
      titulo: `${quantos(pending.length, "recorrente")} por confirmar`,
      detalhe: "Falta dizer o valor deste mês.",
    });
  }
  const extrato = dueImports[0];
  if (extrato) {
    porTratar.push({
      href: "/importar",
      icone: "ficheiro",
      titulo:
        dueImports.length === 1
          ? extrato.status.message
          : `${quantos(dueImports.length, "extrato")} por importar`,
      detalhe: extrato.status.fromDate
        ? `A partir de ${new Date(extrato.status.fromDate).toLocaleDateString("pt-PT")}, em ${extrato.spaceName}`
        : `Em ${extrato.spaceName}`,
    });
  }

  // Com vários passos por dar é por aí que se começa; com um só, é um lembrete.
  const faltaUmPasso = onboarding ? onboarding.total - onboarding.doneCount === 1 : false;
  const passos = onboarding ? <OnboardingCard onboarding={onboarding} /> : null;

  return (
    <>
      {/* O maior texto do ecrã é um número; o nome da página fica para quem a
          percorre pelos cabeçalhos. */}
      <h1 className="sr-only">Saldo</h1>
      {/* Só se houver: a caixa não aparece a quem não tem nada por arranjar,
          e quem a fechar não a vê outra vez nesta visita. */}
      <MovimentosEmFalta bens={semMovimentos} hoje={hojeISO} />

      {/* A coluna da direita vem no meio do código porque no telemóvel o que há
          por tratar lê-se antes da lista. A segunda linha a `1fr` é o que
          impede a coluna alta de abrir um buraco por baixo do saldo. */}
      <div className="duas-colunas xl:grid-rows-[auto_1fr]">
        <div className="space-y-5">
          <CartaoDoSaldo transfers={transfers} nameOf={nameOf} sozinho={ctx.members.length < 2} />
          {faltaUmPasso ? null : passos}
        </div>

        <div className="space-y-5 xl:col-start-2 xl:row-span-2 xl:row-start-1">
          <PorTratar itens={porTratar} />
          {recent.length > 0 ? <GastoDoMes dados={gastoDoMes(recent, hojeISO)} /> : null}
          {faltaUmPasso ? passos : null}
          <InstallPrompt />
        </div>

        <section>
          <div className="flex items-center justify-between gap-3">
            <h2 className="eyebrow">Despesas recentes</h2>
            <Link
              href="/despesas"
              className="inline-flex min-h-[2.5rem] items-center text-[0.8125rem] text-marca-tinta hover:underline"
            >
              Ver todas
            </Link>
          </div>
          {confirmed.length === 0 ? (
            settledCount > 0 ? (
              <SettledState count={settledCount} />
            ) : (
              <EmptyState />
            )
          ) : (
            <ul>
              {confirmed.map((e) => (
                <ExpenseRow
                  key={e.id}
                  expense={e}
                  categoryName={categoryName(e.categoryId)}
                  categoryIcon={categoryIcon(e.categoryId)}
                  payerName={nameOf(e.payerId)}
                />
              ))}
            </ul>
          )}
          {ultimoRegisto ? (
            <p className="mt-4 text-[0.8125rem] text-fg-faint">
              Último registo teu: {new Date(ultimoRegisto).toLocaleDateString("pt-PT")}
              {/* Só quando existe: nada de "0 dias" a envergonhar. */}
              {streak.atual >= 2 ? ` · ${streak.atual} dias seguidos a registar` : ""}
            </p>
          ) : null}
        </section>
      </div>
    </>
  );
}

/** Quem deve a quem, e as duas coisas que se fazem com isso. */
function CartaoDoSaldo({
  transfers,
  nameOf,
  sozinho,
}: {
  transfers: Transfer[];
  nameOf: (id: string) => string;
  sozinho: boolean;
}) {
  const unica = transfers.length === 1 ? transfers[0]! : null;
  const total = transfers.reduce((s, t) => s + t.amountCents, 0);
  const quites = transfers.length === 0;

  return (
    <section className="card p-5 sm:p-7" aria-label="Saldo atual">
      {quites ? (
        <>
          <p className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">
            {sozinho ? "Sem contas a dividir" : "Estão quites"}
          </p>
          <p className="mt-2 text-[0.9375rem] text-fg-muted">
            {sozinho
              ? "Junta alguém a este ambiente para dividir despesas."
              : "Ninguém deve nada a ninguém."}
          </p>
        </>
      ) : (
        <>
          {unica ? (
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-lg text-fg-muted">
              <Pessoa id={unica.fromUserId} nome={nameOf(unica.fromUserId)} />
              deve a
              <Pessoa id={unica.toUserId} nome={nameOf(unica.toUserId)} />
            </p>
          ) : (
            <p className="text-lg text-fg-muted">
              Por acertar, em {quantos(transfers.length, "pagamento")}
            </p>
          )}
          <p className="mt-2 font-display text-5xl font-semibold tracking-tightest tnum sm:text-6xl">
            <span className="dinheiro">{formatCents(total)}</span>
          </p>
          {unica ? null : (
            <ul className="mt-5 space-y-3">
              {transfers.map((t) => (
                <li
                  key={`${t.fromUserId}-${t.toUserId}`}
                  className="flex items-center justify-between gap-4 text-[0.9375rem] text-fg-muted"
                >
                  <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <Pessoa id={t.fromUserId} nome={nameOf(t.fromUserId)} />
                    deve a
                    <Pessoa id={t.toUserId} nome={nameOf(t.toUserId)} />
                  </span>
                  <span className="shrink-0 font-mono tnum text-fg">
                    <span className="dinheiro">{formatCents(t.amountCents)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <div className="mt-6 flex flex-wrap gap-2">
        {quites ? null : (
          <Link href="/acertos" className="btn-primary min-w-[8rem] max-sm:flex-1">
            Acertar
          </Link>
        )}
        {sozinho && quites ? (
          <Link href="/ambiente" className="btn-secondary">
            Juntar alguém
          </Link>
        ) : (
          <Link href="/saldo" className={`btn-secondary min-w-[8rem] ${quites ? "" : "max-sm:flex-1"}`}>
            Ver contas
          </Link>
        )}
      </div>
    </section>
  );
}

function Pessoa({ id, nome }: { id: string; nome: string }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2 font-medium text-fg">
      <Avatar id={id} nome={nome} className="h-7 w-7 text-xs" />
      <span className="min-w-0">{nome}</span>
    </span>
  );
}

interface ItemPorTratar {
  href: string;
  icone: NomeDeIcone;
  titulo: string;
  detalhe: string;
}

/** O que espera por alguém, num cartão só. Sem nada à espera, não há cartão. */
function PorTratar({ itens }: { itens: ItemPorTratar[] }) {
  if (itens.length === 0) return null;
  return (
    <section className="card p-2" aria-labelledby="por-tratar">
      <h2 id="por-tratar" className="eyebrow px-3 pb-1 pt-3">
        Por tratar
      </h2>
      <ul>
        {itens.map((i) => (
          <li key={i.href}>
            <Link
              href={i.href}
              className="flex items-center gap-3 rounded-inner px-3 py-2.5 transition-colors hover:bg-panel2"
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-marca/15 text-marca-tinta">
                <Icone nome={i.icone} tamanho={18} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-fg">{i.titulo}</span>
                <span className="block text-[0.8125rem] leading-snug text-fg-muted">{i.detalhe}</span>
              </span>
              <Icone nome="seta" tamanho={16} className="shrink-0 text-fg-faint" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Período fechado: as despesas estão liquidadas, não desaparecidas. */
function SettledState({ count }: { count: number }) {
  return (
    <Vazio
      icone="certo"
      titulo="Período fechado"
      acao={
        <Link href="/despesas" className="btn-secondary">
          Ver despesas
        </Link>
      }
    >
      {count === 1
        ? "A despesa do período ficou liquidada. As novas aparecem aqui."
        : `As ${quantos(count, "despesa")} do período ficaram liquidadas. As novas aparecem aqui.`}
    </Vazio>
  );
}

function EmptyState() {
  return (
    <Vazio
      icone="movimentos"
      titulo="Ainda não há despesas"
      acao={
        <Link href="/despesas/nova" className="btn-primary">
          Adicionar a primeira
        </Link>
      }
    >
      As que registares aparecem aqui, da mais recente para a mais antiga.
    </Vazio>
  );
}
