import Link from "next/link";
import { redirect } from "next/navigation";
import { getSpaceContext } from "@/lib/space";
import { getSpaceBalance } from "@/lib/services/balance-service";
import { lerAcertos, lerDespesasPartilhadas } from "@/lib/data/leituras";
import { ehEntrada, formatCents, hojeEmPortugal, palavrasDoMontante } from "@/lib/domain";
import { saldoPorMes, type MovimentoComEfeito } from "@/lib/domain/saldo-por-mes";
import { quantos } from "@/lib/texto";
import { Cabecalho } from "@/components/ui/Cabecalho";
import { ComoSeCalcula } from "@/components/ui/ComoSeCalcula";
import { Icone } from "@/components/ui/Icones";
import { Segmentos } from "@/components/ui/Segmentos";
import { Vazio } from "@/components/ui/Vazio";

export const metadata = { title: "Saldo explicado · Rachar" };
export const dynamic = "force-dynamic";

/** Meses abertos ao chegar. Os outros mostram o subtotal e abrem com um toque. */
const MESES_ABERTOS = 3;

export default async function SaldoPage({ searchParams }: { searchParams: { pessoa?: string } }) {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") redirect("/despesas");
  // As mesmas leituras que o saldo faz por dentro, memoizadas: servem para dizer
  // quem pagou, que a contribuição não traz.
  const [{ balance, transfers }, despesas, acertos] = await Promise.all([
    getSpaceBalance(ctx.space.id, ctx.fullMembers, ctx.viewerMemberId),
    lerDespesasPartilhadas(ctx.space.id, ctx.viewerMemberId),
    lerAcertos(ctx.space.id),
  ]);
  const nameOf = (id: string) => ctx.members.find((m) => m.id === id)?.name ?? id;
  const pagadorDe = new Map(despesas.map((e) => [e.id, e.payerId]));
  const acertoDe = new Map(acertos.map((s) => [s.id, s]));

  // Quem já saiu e ainda tem contas por fechar também entra: sem essa parte, as
  // posições não somavam zero e ninguém percebia porquê.
  const plenos = ctx.fullMembers.map((m) => m.id);
  const pessoas = [
    ...plenos,
    ...Object.keys(balance.netByUser).filter(
      (id) => !plenos.includes(id) && balance.netByUser[id] !== 0,
    ),
  ];
  const pessoa =
    [searchParams.pessoa, ctx.viewerMemberId].find((id) => id && pessoas.includes(id)) ??
    pessoas[0] ??
    ctx.viewerMemberId;
  const souEu = pessoa === ctx.viewerMemberId;
  const net = balance.netByUser[pessoa] ?? 0;
  const meses = saldoPorMes(balance.contributions, pessoa);
  const anoAtual = hojeEmPortugal().slice(0, 4);

  return (
    <div className="max-w-3xl space-y-6">
      <Cabecalho
        voltar={
          <Link href="/dashboard" className="inline-flex min-h-[2.5rem] items-center hover:text-fg">
            ← Saldo
          </Link>
        }
        titulo="Como é composto"
        frase="O que cada despesa e cada acerto fez ao saldo, mês a mês."
      />

      <section className="card p-5 sm:p-6" aria-label="Saldo atual">
        {transfers.length === 0 ? (
          <p className="font-display text-2xl font-semibold tracking-tight">Estão quites</p>
        ) : (
          <ul className="space-y-2">
            {transfers.map((t) => (
              <li
                key={`${t.fromUserId}-${t.toUserId}`}
                className="flex items-baseline justify-between gap-4 text-base"
              >
                <span className="min-w-0 text-fg-muted">
                  <span className="font-medium text-fg">{nameOf(t.fromUserId)}</span> deve a{" "}
                  <span className="font-medium text-fg">{nameOf(t.toUserId)}</span>
                </span>
                <span className="shrink-0 font-display text-2xl font-semibold tracking-tight tnum">
                  <span className="dinheiro">{formatCents(t.amountCents)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}

        {/* Com duas pessoas a posição de cada uma é a frase de cima, dita outra
            vez. Só com três ou mais é que acrescenta. */}
        {pessoas.length > 2 ? (
          <div className="mt-5 border-t border-hair2 pt-4">
            <h2 className="eyebrow">Posição de cada pessoa</h2>
            <ul className="mt-2 space-y-1.5">
              {pessoas.map((id) => {
                const n = balance.netByUser[id] ?? 0;
                return (
                  <li key={id} className="flex items-baseline justify-between gap-4 text-[0.9375rem]">
                    <span className="min-w-0">{nameOf(id)}</span>
                    <span className={`shrink-0 font-mono text-sm tnum ${corDo(n)}`}>
                      {n > 0 ? "recebe " : n < 0 ? "deve " : ""}
                      <span className="dinheiro">{formatCents(Math.abs(n))}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        <ComoSeCalcula className="mt-3">
          <p>
            Em cada despesa, quem pagou fica com o valor inteiro a seu favor e a cada pessoa
            desconta-se a parte que lhe cabe. O que sobra é o efeito dessa despesa no saldo dela.
          </p>
          <p>
            Um acerto é dinheiro que passou de uma pessoa para outra: abate à dívida de quem pagou e
            ao que a outra tinha a receber.
          </p>
          <p>
            A soma dos meses dá o saldo. Despesas por confirmar ou por aprovar ainda não contam, e as
            pessoais nunca contam.
          </p>
        </ComoSeCalcula>
      </section>

      {meses.length === 0 ? (
        <Vazio
          icone="saldo"
          titulo="Ainda não há contas a explicar"
          acao={
            <Link href="/despesas/nova" className="btn-primary">
              Adicionar despesa
            </Link>
          }
        >
          As despesas partilhadas e os acertos aparecem aqui, com o que cada um mexeu no saldo.
        </Vazio>
      ) : (
        <section aria-labelledby="por-mes">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <h2 id="por-mes" className="font-display text-lg font-semibold tracking-tight">
              {souEu ? "O efeito no teu saldo" : `O efeito no saldo de ${nameOf(pessoa)}`}
            </h2>
            {pessoas.length > 2 ? (
              <Segmentos
                rotulo="Ver o saldo de"
                atual={pessoa}
                opcoes={pessoas.map((id) => ({
                  id,
                  label: id === ctx.viewerMemberId ? "Tu" : nameOf(id),
                  href: `/saldo?pessoa=${encodeURIComponent(id)}`,
                }))}
              />
            ) : null}
          </div>
          <p className="mt-1 text-[0.8125rem] text-fg-muted">
            <span className="text-credit">+</span> é a {souEu ? "teu" : "seu"} favor,{" "}
            <span className="text-debt">−</span> é {souEu ? "o que ficas" : "o que fica"} a dever.
          </p>

          <div className="mt-3">
            {meses.map((m, i) => (
              <details key={m.ym} open={i < MESES_ABERTOS} className="group/mes">
                <summary className="-mx-2 flex min-h-[3rem] cursor-pointer list-none items-center gap-2 rounded-lg px-2 py-2 transition-colors hover:bg-panel2/50 [&::-webkit-details-marker]:hidden">
                  <Icone
                    nome="seta"
                    tamanho={16}
                    className="shrink-0 text-fg-faint transition-transform duration-150 group-open/mes:rotate-90"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="font-medium text-fg">{nomeDoMes(m.ym, anoAtual)}</span>{" "}
                    <span className="whitespace-nowrap text-[0.8125rem] text-fg-faint">
                      {quantos(m.movimentos.length, "movimento")}
                    </span>
                  </span>
                  <Efeito cents={m.subtotalCents} forte />
                </summary>
                <ul className="mb-4">
                  {m.movimentos.map((c) => (
                    <Movimento
                      key={`${c.source}-${c.id}`}
                      c={c}
                      pagador={nameOf(pagadorDe.get(c.id) ?? "")}
                      acerto={acertoDe.get(c.id)}
                      nameOf={nameOf}
                    />
                  ))}
                </ul>
              </details>
            ))}
          </div>

          <div className="mt-2 flex items-baseline justify-between gap-4 border-t border-hair pt-4">
            <p className="min-w-0 text-[0.9375rem] font-medium">
              Soma dos meses
              <span className="block text-[0.8125rem] font-normal text-fg-muted">
                {net === 0
                  ? "As contas estão a zero."
                  : net > 0
                    ? `É o que ${souEu ? "tens" : `${nameOf(pessoa)} tem`} a receber.`
                    : `É o que ${souEu ? "tens" : `${nameOf(pessoa)} tem`} a pagar.`}
              </span>
            </p>
            {/* Somada das linhas e não copiada do saldo: se um dia não batesse
                certo com o cartão de cima, tinha de se ver aqui. */}
            <Efeito cents={meses.reduce((s, m) => s + m.subtotalCents, 0)} forte />
          </div>
        </section>
      )}
    </div>
  );
}

function corDo(cents: number): string {
  return cents > 0 ? "text-credit" : cents < 0 ? "text-debt" : "text-fg-muted";
}

function Efeito({ cents, forte = false }: { cents: number; forte?: boolean }) {
  return (
    <span
      className={`shrink-0 text-right font-mono tnum ${forte ? "text-base font-medium" : "text-[0.9375rem]"} ${corDo(cents)}`}
    >
      <span className="dinheiro">
        {cents > 0 ? "+" : cents < 0 ? "−" : ""}
        {formatCents(Math.abs(cents))}
      </span>
    </span>
  );
}

/** "Agosto", ou "Dezembro de 2025" quando não é deste ano. */
function nomeDoMes(ym: string, anoAtual: string): string {
  const nome = new Date(`${ym}-01T00:00:00Z`).toLocaleDateString("pt-PT", {
    month: "long",
    timeZone: "UTC",
  });
  const inicial = nome.charAt(0).toUpperCase() + nome.slice(1);
  return ym.startsWith(anoAtual) ? inicial : `${inicial} de ${ym.slice(0, 4)}`;
}

function Movimento({
  c,
  pagador,
  acerto,
  nameOf,
}: {
  c: MovimentoComEfeito;
  pagador: string;
  acerto?: { fromUserId: string; toUserId: string; note?: string | null };
  nameOf: (id: string) => string;
}) {
  const dia = new Date(`${c.date.slice(0, 10)}T00:00:00Z`).toLocaleDateString("pt-PT", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "UTC",
  });
  /**
   * Um movimento de sinal negativo é dinheiro que entrou para a casa. Mostra-se
   * sem o sinal: a etiqueta já diz de que lado está, e o sinal que interessa
   * aqui é o do efeito, à direita.
   */
  const entrada = c.source === "expense" && ehEntrada(c.amountCents);
  // Quase tudo é despesa. Só leva etiqueta o que não é.
  const etiqueta =
    c.source === "settlement" ? "Acerto" : entrada ? palavrasDoMontante(c.amountCents).substantivo : null;
  const titulo = acerto
    ? `${nameOf(acerto.fromUserId)} pagou a ${nameOf(acerto.toUserId)}`
    : c.description;

  const conteudo = (
    <>
      <div className="min-w-0 flex-1">
        <p className="text-[0.9375rem] font-medium leading-snug text-fg">
          <span className="line-clamp-2">{titulo}</span>
        </p>
        <p className="mt-0.5 text-[0.8125rem] leading-relaxed text-fg-muted">
          {etiqueta ? <span className="chip mr-1.5">{etiqueta}</span> : null}
          {dia}
          {acerto ? " · " : ` · ${pagador} ${entrada ? "recebeu" : "pagou"} `}
          <span className="dinheiro">{formatCents(Math.abs(c.amountCents))}</span>
          {acerto?.note ? ` · ${acerto.note}` : null}
        </p>
      </div>
      <Efeito cents={c.efeitoCents} />
    </>
  );

  return (
    <li>
      {c.source === "expense" ? (
        // Sem prefetch, como nas listas de despesas: cada linha é um formulário.
        <Link href={`/despesas/${c.id}/editar`} prefetch={false} className="row py-3">
          {conteudo}
        </Link>
      ) : (
        <div className="row py-3">{conteudo}</div>
      )}
    </li>
  );
}
