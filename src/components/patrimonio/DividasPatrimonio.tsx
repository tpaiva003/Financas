import { ListaDeBens } from "@/components/AssetListSort";
import { Cabecalho } from "@/components/ui/Cabecalho";
import { Vazio } from "@/components/ui/Vazio";
import { formatCents, payoffMonth } from "@/lib/domain";
import { quantos } from "@/lib/texto";
import { AdicionarBem } from "./AdicionarBem";
import { prepararBem } from "./bem";
import type { DadosDoPatrimonio } from "./dados";
import { mesEAno } from "./formato";

/** As dívidas: quanto se deve, quanto sai por mês e quando acaba. */
export function DividasPatrimonio({ d }: { d: DadosDoPatrimonio }) {
  const { rates, shown, net } = d;
  const opcoes = {
    members: d.memberOptions,
    bensFinanciaveis: d.bensFinanciaveis,
    podeLerContrato: d.podeLerContrato,
  };
  const adicionar = <AdicionarBem contexto="dividas" {...opcoes} />;
  const semPlano = shown.length - rates.amortisingCount;

  return (
    <>
      <Cabecalho
        titulo="Dívidas"
        frase="Quanto deves, quanto sai por mês e quando acaba."
        acoes={shown.length > 0 ? adicionar : undefined}
      />

      {shown.length === 0 ? (
        <Vazio icone="certo" titulo="Não tens dívidas registadas" acao={adicionar}>
          Se tens um crédito, regista-o aqui: a app diz-te quanto falta, quanto pagas de juros e em
          que mês acaba.
        </Vazio>
      ) : (
        <>
          <section className="card p-5 sm:p-6">
            <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-3">
              <div>
                <dt className="eyebrow">Deves</dt>
                <dd className="mt-1 font-display text-3xl font-semibold tracking-tight tnum">
                  <span className="dinheiro">{formatCents(net.totalLiabilitiesCents)}</span>
                </dd>
              </div>
              {rates.monthlyPaymentsCents > 0 ? (
                <div>
                  <dt className="eyebrow">Sai por mês</dt>
                  <dd className="mt-1 font-display text-3xl font-semibold tracking-tight tnum">
                    <span className="dinheiro">{formatCents(rates.monthlyPaymentsCents)}</span>
                  </dd>
                </div>
              ) : null}
              {rates.lastPayoffMonths !== null ? (
                <div>
                  <dt className="eyebrow">Acaba em</dt>
                  <dd className="mt-1 font-display text-3xl font-semibold tracking-tight">
                    {mesEAno(payoffMonth(d.today, rates.lastPayoffMonths))}
                  </dd>
                </div>
              ) : null}
            </dl>
            {rates.annualDebtInterestCents > 0 ? (
              <p className="mt-4 border-t border-hair pt-3 text-sm text-fg-muted">
                No próximo ano, <span className="dinheiro text-fg">{formatCents(rates.annualDebtInterestCents)}</span>{" "}
                são juros.
              </p>
            ) : null}
            {/* Uma soma de prestações a que falta uma dívida parece certa. */}
            {semPlano > 0 ? (
              <p className="mt-2 text-sm text-warn">
                {quantos(semPlano, "dívida")} sem prestação conhecida:{" "}
                {semPlano === 1 ? "não entra" : "não entram"} no que sai por mês nem na data do fim.
              </p>
            ) : null}
          </section>

          <ListaDeBens
            titulo="Créditos e empréstimos"
            resumo={quantos(shown.length, "dívida")}
            opcoes={opcoes}
            bens={shown.map((a) =>
              prepararBem({
                asset: a,
                stored: d.stored.find((s) => s.id === a.id) ?? null,
                today: d.today,
                liquido: null,
                anexos: d.anexosDe(a.id),
              }),
            )}
          />
        </>
      )}
    </>
  );
}
