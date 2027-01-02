import Link from "next/link";
import { redirect } from "next/navigation";
import { getSpaceContext } from "@/lib/space";
import { lerAcertos, lerDespesasPartilhadas } from "@/lib/data/leituras";
import { getSpaceBalance } from "@/lib/services/balance-service";
import { hojeEmPortugal, formatCents, type Settlement } from "@/lib/domain";
import { quantos } from "@/lib/texto";
import { valorDeCampo } from "@/lib/valor-de-campo";
import { RegistarPagamento } from "@/components/RegistarPagamento";
import { SettlementForm } from "@/components/SettlementForm";
import { ClosePeriodPanel } from "@/components/ClosePeriodPanel";
import { TransferBalanceForm } from "@/components/TransferBalanceForm";
import { Avatar } from "@/components/ui/Avatar";
import { Cabecalho } from "@/components/ui/Cabecalho";
import { Folha } from "@/components/ui/Folha";
import { Icone } from "@/components/ui/Icones";
import { Vazio } from "@/components/ui/Vazio";

export const metadata = { title: "Acertos · Rachar" };
export const dynamic = "force-dynamic";

/** Acertos à vista ao chegar. Os mais antigos ficam a um toque. */
const RECENTES = 10;

export default async function AcertosPage() {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") redirect("/despesas");
  // As mesmas leituras que o getSpaceBalance faz por dentro — o memo por
  // pedido (lib/data/leituras) junta as duas em uma de cada.
  const [settlements, { transfers }, sharedExpenses] = await Promise.all([
    lerAcertos(ctx.space.id),
    getSpaceBalance(ctx.space.id, ctx.fullMembers, ctx.viewerMemberId),
    lerDespesasPartilhadas(ctx.space.id, ctx.viewerMemberId),
  ]);
  const nameOf = (id: string) => ctx.members.find((m) => m.id === id)?.name ?? id;
  const today = hojeEmPortugal();

  const openCount = sharedExpenses.filter((e) => !e.settledAt && e.status === "confirmed").length;
  const settledCount = sharedExpenses.filter((e) => e.settledAt).length;
  const transfersTotal = transfers.reduce((acc, t) => acc + t.amountCents, 0);

  const otherSpaces = ctx.spaces.filter((s) => s.id !== ctx.space.id);
  const canTransfer = ctx.fullMembers.length === 2 && transfers.length > 0 && otherSpaces.length > 0;

  const first = transfers[0];
  const suggested = first
    ? {
        fromUserId: first.fromUserId,
        toUserId: first.toUserId,
        amount: valorDeCampo(first.amountCents),
      }
    : null;

  /**
   * As ações daqui gravam e voltam a esta mesma página, por isso o React não
   * desmonta nada: sem uma chave que mude, a caixa de confirmar ficava aberta
   * depois de gravar, e o gesto seguinte era confirmar outra vez.
   */
  const versao = `${settlements.length}-${openCount}-${settledCount}`;
  const podeDividir = ctx.fullMembers.length > 1;
  const recentes = settlements.slice(0, RECENTES);
  const antigos = settlements.slice(RECENTES);

  return (
    <div className="space-y-6">
      <Cabecalho titulo="Acertos" frase="Regista aqui o dinheiro que passou de uma pessoa para outra." />

      {/* A segunda linha a `1fr` impede a coluna da direita, que é mais alta, de
          abrir um buraco entre o cartão e o histórico. */}
      <div className="duas-colunas xl:grid-rows-[auto_1fr]">
        <section className="card p-5 sm:p-7" aria-label="Por acertar">
          {transfers.length === 0 ? (
            <>
              <p className="font-display text-3xl font-semibold tracking-tight">Estão quites</p>
              <p className="mt-1.5 text-[0.9375rem] text-fg-muted">Não há nada a pagar.</p>
            </>
          ) : (
            <ul className="space-y-6">
              {transfers.map((t) => (
                <li
                  key={`${t.fromUserId}-${t.toUserId}`}
                  className="flex flex-wrap items-end justify-between gap-x-6 gap-y-5"
                >
                  <p className="min-w-0 text-lg text-fg-muted">
                    <span className="font-medium text-fg">{nameOf(t.fromUserId)}</span> paga{" "}
                    <span
                      className={`block font-display font-semibold tracking-tight tnum text-fg ${
                        transfers.length === 1 ? "my-1 text-4xl sm:text-5xl" : "text-2xl"
                      }`}
                    >
                      <span className="dinheiro">{formatCents(t.amountCents)}</span>
                    </span>{" "}
                    a <span className="font-medium text-fg">{nameOf(t.toUserId)}</span>
                  </p>
                  <RegistarPagamento
                    key={versao}
                    de={{ id: t.fromUserId, nome: nameOf(t.fromUserId) }}
                    para={{ id: t.toUserId, nome: nameOf(t.toUserId) }}
                    valor={valorDeCampo(t.amountCents)}
                    // Também é dinheiro: a caixa tapa-o onde o desenha.
                    etiqueta={formatCents(t.amountCents)}
                    hoje={today}
                    principal={transfers.length === 1}
                  />
                </li>
              ))}
            </ul>
          )}
          <Link
            href="/saldo"
            className="-mb-2 mt-4 inline-flex min-h-[2.5rem] items-center text-[0.8125rem] text-marca-tinta hover:underline"
          >
            Ver as contas
          </Link>
        </section>

        {podeDividir || openCount > 0 || settledCount > 0 ? (
          <section
            aria-labelledby="outras-formas"
            className="card p-5 xl:col-start-2 xl:row-span-2 xl:row-start-1"
          >
            <h2 id="outras-formas" className="eyebrow">Outras opções</h2>
            <div className="mt-4 space-y-5">
              {podeDividir ? (
                <div>
                  <h3 className="text-[0.9375rem] font-medium">Pagou-se outro valor</h3>
                  <p className="mb-3 mt-0.5 text-[0.8125rem] leading-snug text-fg-muted">
                    Só uma parte, um valor redondo ou um pagamento antigo.
                  </p>
                  <Folha key={versao} botao="Registar outro valor" titulo="Registar outro valor">
                    <SettlementForm
                      members={ctx.fullMembers.map((m) => ({ id: m.id, name: m.name }))}
                      today={today}
                      suggested={suggested}
                    />
                  </Folha>
                </div>
              ) : null}

              {canTransfer ? (
                <div>
                  <h3 className="text-[0.9375rem] font-medium">Passar para outro ambiente</h3>
                  <p className="mb-3 mt-0.5 text-[0.8125rem] leading-snug text-fg-muted">
                    Em vez de pagar agora, a dívida muda de ambiente.
                  </p>
                  <Folha key={versao} botao="Transferir saldo" titulo="Transferir saldo">
                    {/* Também é dinheiro: o formulário tapa-o onde o desenha. */}
                    <TransferBalanceForm
                      spaces={otherSpaces.map((s) => ({ id: s.id, name: s.name }))}
                      balanceLabel={formatCents(transfersTotal)}
                    />
                  </Folha>
                </div>
              ) : null}

              {/* Congelado, estas ações não fazem nada nem o dizem: o aviso do
                  topo já explica porquê. O rótulo do saldo é dinheiro, e é o
                  ClosePeriodPanel que lhe põe a classe `dinheiro`. */}
              {ctx.congelado ? null : (
                <ClosePeriodPanel
                  key={versao}
                  hasBalance={transfers.length > 0}
                  balanceLabel={formatCents(transfersTotal)}
                  openCount={openCount}
                  settledCount={settledCount}
                />
              )}
            </div>
          </section>
        ) : null}

        <section aria-labelledby="historico">
          <h2 id="historico" className="font-display text-lg font-semibold tracking-tight">
            Acertos feitos
          </h2>
          {settlements.length === 0 ? (
            <Vazio icone="certo" titulo="Ainda não há acertos" className="mt-3">
              Cada pagamento registado fica aqui, com a data e a nota.
            </Vazio>
          ) : (
            <>
              <ul className="mt-1">
                {recentes.map((s) => (
                  <Acerto key={s.id} s={s} nameOf={nameOf} />
                ))}
              </ul>
              {antigos.length > 0 ? (
                <details className="group/antigos">
                  <summary className="inline-flex min-h-[2.75rem] cursor-pointer list-none items-center gap-1 text-sm text-fg-muted hover:text-fg">
                    <Icone
                      nome="seta"
                      tamanho={14}
                      className="shrink-0 transition-transform group-open/antigos:rotate-90"
                    />
                    Mais {quantos(antigos.length, "acerto")}
                  </summary>
                  <ul>
                    {antigos.map((s) => (
                      <Acerto key={s.id} s={s} nameOf={nameOf} />
                    ))}
                  </ul>
                </details>
              ) : null}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function Acerto({ s, nameOf }: { s: Settlement; nameOf: (id: string) => string }) {
  return (
    <li className="row">
      <Avatar id={s.fromUserId} nome={nameOf(s.fromUserId)} className="h-9 w-9 text-sm" />
      <div className="min-w-0 flex-1">
        <p className="text-[0.9375rem] leading-snug text-fg-muted">
          <span className="font-medium text-fg">{nameOf(s.fromUserId)}</span> pagou a{" "}
          <span className="font-medium text-fg">{nameOf(s.toUserId)}</span>
        </p>
        <p className="mt-0.5 text-[0.8125rem] text-fg-muted">
          {new Date(s.date).toLocaleDateString("pt-PT")}
          {s.note ? ` · ${s.note}` : ""}
        </p>
      </div>
      <div className="shrink-0 font-mono text-[0.9375rem] tnum text-fg">
        <span className="dinheiro">{formatCents(s.amountCents, s.currency)}</span>
      </div>
    </li>
  );
}
