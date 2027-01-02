/**
 * A carteira por setor, e as empresas por dinheiro que lhes entrou.
 *
 * **A pergunta a que isto responde e a lista de investimentos não responde.**
 * Doze linhas diferentes parecem doze apostas diferentes, e podem ser doze
 * apostas na mesma coisa. O número que desfaz essa sensação é sempre o mesmo:
 * quanto por cento está no maior setor.
 *
 * **As duas leituras estão lado a lado de propósito.** O peso no valor de hoje
 * diz onde é que o dinheiro está; o peso no dinheiro que entrou diz onde é que
 * se decidiu pô-lo. Um setor que subiu muito ocupa mais peso do que alguma vez
 * se decidiu dar-lhe — e é assim que uma concentração aparece sem ninguém a ter
 * escolhido.
 */

import Link from "next/link";
import {
  ESCOLHAS,
  FUNDOS,
  buildNetWorth,
  carteiraPorSetor,
  carteiraPorTipo,
  derivePosition,
  empresasPorReforco,
  escolhasContraFundos,
  formatCents,
  type GrupoDeSetor,
  type PosicaoDoSetor,
  type Trade,
} from "@/lib/domain";
import { conclusaoDaCarteira } from "@/lib/domain/frase-relatorio";
import type { Asset } from "@/lib/data";
import { porConsultar } from "@/lib/services/setores-service";
import { Barra } from "@/components/relatorios/Barra";
import { Frase } from "@/components/relatorios/Frase";
import { ComoSeCalcula } from "@/components/ui/ComoSeCalcula";
import { DescobrirSetores } from "@/components/DescobrirSetores";
import { quantos } from "@/lib/texto";
import {
  ClassificarInvestimentos,
  type PorClassificar,
} from "@/components/ClassificarInvestimentos";

/** Compras e custos somam; vendas subtraem. Ver `reforcosPorMes`. */
function reforcoDe(movs: readonly Trade[]): number {
  return movs.reduce((s, t) => {
    const v = Math.abs(t.amountCents || 0);
    if (t.kind === "compra" || t.kind === "custo") return s + v;
    if (t.kind === "venda") return s - v;
    return s;
  }, 0);
}

export function AnaliseSetores({
  stored,
  tradesByAsset,
}: {
  stored: Asset[];
  tradesByAsset: Map<string, Trade[]>;
}) {
  const investimentos = stored.filter((a) => a.kind === "investimento");
  if (investimentos.length === 0) return null;

  // A mesma derivação do resto da app: quando há movimentos datados são eles
  // que dizem quantas unidades se tem e quanto custaram.
  const derivados = investimentos.map((a) => {
    const d = derivePosition(a, tradesByAsset.get(a.id) ?? []);
    return d.derived ? { ...a, quantity: d.quantity, unitCostCents: d.unitCostCents, custoTotalCents: d.position?.costCents } : a;
  });
  const net = buildNetWorth(derivados);
  const vistaDe = new Map(net.assets.map((v) => [v.id, v]));

  const posicoes: PosicaoDoSetor[] = derivados.map((a) => {
    const v = vistaDe.get(a.id);
    return {
      id: a.id,
      nome: a.name,
      setor: a.sector ?? null,
      instrumento: a.instrumento ?? null,
      valorCents: v?.currentValueCents ?? 0,
      custoCents: Math.round((a.quantity ?? 0) * (a.unitCostCents ?? 0)),
      reforcoCents: reforcoDe(tradesByAsset.get(a.id) ?? []),
    };
  });

  const carteira = carteiraPorSetor(posicoes);
  const porTipo = carteiraPorTipo(posicoes);
  const contra = escolhasContraFundos(porTipo);
  const empresas = empresasPorReforco(posicoes);

  /**
   * Quem falta arrumar, para se poder arrumar aqui.
   *
   * Só posições que ainda valem alguma coisa: classificar à mão uma posição
   * fechada é trabalho para não mudar percentagem nenhuma.
   */
  const abertos = new Set(
    posicoes.filter((p) => p.valorCents > 0 || p.custoCents > 0).map((p) => p.id),
  );
  /**
   * Um fundo sem setor não está por classificar: a fonte não classifica fundos
   * por setor, e pedir um setor para um ETF do mundo inteiro é pedir uma
   * resposta que não existe. O que falta a um fundo é o tipo, se lhe faltar.
   */
  const faltaAlgumaCoisa = (a: Asset) => {
    const t = (a.instrumento ?? "").trim().toUpperCase();
    if (!t) return true;
    if (t === "ETF" || t === "MUTUALFUND") return false;
    return !a.sector;
  };
  /**
   * O que falta classificar são só fundos?
   *
   * Muda o que o ecrã diz por cima das percentagens: um fundo sem setor é o
   * normal, e chamar-lhe lacuna deixava um aviso que nunca se podia fechar.
   */
  const semSetor = carteira.grupos.find((g) => g.porClassificar);
  const soFundosPorClassificar =
    (semSetor?.posicoes.length ?? 0) > 0 &&
    semSetor!.posicoes.every((p) => {
      const t = (p.instrumento ?? "").trim().toUpperCase();
      return t === "ETF" || t === "MUTUALFUND";
    });

  const porClassificar: PorClassificar[] = investimentos
    .filter((a) => abertos.has(a.id) && faltaAlgumaCoisa(a))
    .map((a) => ({
      id: a.id,
      nome: a.name,
      setor: a.sector ?? null,
      instrumento: a.instrumento ?? null,
      temSimbolo: Boolean(a.symbol),
    }));
  /*
    Só os que dá para ir buscar: sem símbolo não há a quem perguntar.

    A conta é a do serviço e não uma cópia dela: eram duas definições do mesmo
    "quem falta", e a do botão ficou para trás quando a do lote passou a contar
    também com o tipo do instrumento — um botão a dizer zero por cima de uma
    lista por classificar.
  */
  const porPerguntar = porConsultar(investimentos);

  if (carteira.grupos.length === 0) return null;

  const frase = conclusaoDaCarteira(carteira);

  return (
    <div className="space-y-6">
      {/* Encostada ao título, como nas outras páginas da Análise. */}
      {frase ? (
        <div className="-mt-3">
          <Frase pedacos={frase} />
        </div>
      ) : null}

      <div className="duas-colunas">
        <section className="card p-5 sm:p-6">
          <h2 className="eyebrow">Por setor</h2>

          {/*
            O que as percentagens valem, dito por cima delas e sempre à vista.

            Com 40% da carteira por classificar, "o maior setor tem 22%" pode
            estar errado por muito, e um ecrã que mostre a percentagem sem dizer
            isto apresenta uma conta incompleta como se fosse a conta. De um
            fundo diz-se outra coisa: não tem um setor para dar, e um aviso que
            nunca se pode fechar ensina a ignorar os avisos todos.
          */}
          {carteira.porClassificar > 0 ? (
            <p className="mt-1 text-[0.8125rem] leading-snug text-fg-muted">
              {soFundosPorClassificar ? (
                <>
                  {umaCasa(carteira.porClassificarPct)}% do valor são fundos, que não têm um setor:
                  estão em vários. O resto são as empresas que escolheste.
                </>
              ) : (
                <>
                  {carteira.porClassificar === 1
                    ? "Um investimento ainda não tem setor"
                    : `${carteira.porClassificar} investimentos ainda não têm setor`}{" "}
                  ({umaCasa(carteira.porClassificarPct)}% do valor). Até lá, as percentagens estão
                  incompletas.
                </>
              )}
            </p>
          ) : null}

          <ListaDeGrupos grupos={carteira.grupos} sujeito={() => "este setor"} />

          {porPerguntar > 0 || porClassificar.length > 0 ? (
            <div className="mt-4 border-t border-hair2 pt-3">
              {porPerguntar > 0 ? <DescobrirSetores porPerguntar={porPerguntar} /> : null}
              <ClassificarInvestimentos bens={porClassificar} />
            </div>
          ) : null}
        </section>

        {/*
          Escolher empresas ou comprar o mercado inteiro. O setor diz a que é que
          o dinheiro está exposto; isto diz quanto dele é decisão tua, e é a
          única leitura da página que responde a "as minhas escolhas valeram a
          pena?".
        */}
        {porTipo.grupos.length > 1 ? (
          <section className="card p-5 sm:p-6">
            <h2 className="eyebrow">Empresas escolhidas ou fundos</h2>
            {contra ? (
              <p className="mt-1 text-sm text-fg">
                {contra.diferencaPontos === 0 ? (
                  "As empresas que escolheste renderam o mesmo que os fundos."
                ) : (
                  <>
                    As empresas que escolheste estão{" "}
                    <span className={contra.diferencaPontos > 0 ? "text-credit" : "text-debt"}>
                      {umaCasa(Math.abs(contra.diferencaPontos))} pontos
                    </span>{" "}
                    {contra.diferencaPontos > 0 ? "à frente" : "atrás"} dos fundos.
                  </>
                )}
              </p>
            ) : null}
            <ListaDeGrupos
              grupos={porTipo.grupos}
              sujeito={(g) =>
                g.nome === FUNDOS ? "os fundos" : g.nome === ESCOLHAS ? "as empresas" : "este grupo"
              }
            />
            {contra ? (
              <ComoSeCalcula titulo="O que esta comparação vale" className="mt-3">
                <p>
                  É o ganho sobre o que custou o que ainda tens, dos dois lados. As posições já
                  vendidas não entram.
                </p>
                <p>
                  Não conta com o tempo: uma posição aberta o mês passado teve menos tempo para
                  subir do que uma de há três anos.
                </p>
              </ComoSeCalcula>
            ) : null}
          </section>
        ) : null}
      </div>

      {empresas.length > 0 ? (
        <section className="card p-5 sm:p-6">
          <h2 className="eyebrow">Onde puseste mais dinheiro</h2>
          <ul className="mt-2 divide-y divide-hair2">
            {empresas.map((e) => (
              <li key={e.id}>
                <Link
                  href={`/patrimonio/ativos/${e.id}`}
                  className="-mx-2 flex items-start justify-between gap-4 rounded-lg px-2 py-3 text-sm transition-colors hover:bg-panel2/40"
                >
                  <span className="min-w-0">
                    <span className="block text-fg">{e.nome}</span>
                    <span className="mt-0.5 block text-xs text-fg-muted">
                      Entrou <span className="dinheiro tnum">{formatCents(e.reforcoCents)}</span>
                      {e.pesoDoReforcoPct !== null ? `, ${umaCasa(e.pesoDoReforcoPct)}% do total` : ""}
                      {e.setor ? ` · ${e.setorPorExtenso}` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-mono tnum text-fg">
                      <span className="dinheiro">{formatCents(e.valorCents)}</span>
                    </span>
                    <span className="mt-0.5 block text-xs">
                      {e.ganhoPct === null ? (
                        <span className="text-fg-muted">sem custo registado</span>
                      ) : (
                        <Ganho pct={e.ganhoPct} />
                      )}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <ComoSeCalcula className="mt-2">
            <p>
              A ordem é a do dinheiro que entrou e não a do que vale hoje: a pergunta é sobre as
              decisões que tomaste, e a maior posição de hoje pode ser a que menos dinheiro levou.
            </p>
            {/* A mesma nota que o resumo do património já faz: são contas
                diferentes, e sem isto pareciam contradizer-se. */}
            <p>
              &ldquo;Entrou&rdquo; é todo o dinheiro que alguma vez foi para lá, menos o que saiu em
              vendas. O ganho é sobre o custo do que ainda tens, por isso os dois não têm de bater
              um com o outro.
            </p>
          </ComoSeCalcula>
        </section>
      ) : null}
    </div>
  );
}

const umaCasa = (n: number) => String(n).replace(".", ",");

function Ganho({ pct }: { pct: number }) {
  return (
    <span className={`tnum ${pct > 0 ? "text-credit" : pct < 0 ? "text-debt" : "text-fg-muted"}`}>
      {pct > 0 ? "+" : ""}
      {umaCasa(pct)}%
    </span>
  );
}

/** Cada grupo com o valor, o ganho e o peso na carteira, que é a barra. */
function ListaDeGrupos({
  grupos,
  sujeito,
}: {
  grupos: GrupoDeSetor[];
  /** Como se chama ao grupo a meio de uma frase. */
  sujeito: (g: GrupoDeSetor) => string;
}) {
  return (
    <ul className="mt-4 space-y-4">
      {grupos.map((g) => (
        <li key={g.nome}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className={`min-w-0 ${g.porClassificar ? "text-fg-muted" : "text-fg"}`}>{g.nome}</span>
            <span className="shrink-0 font-mono tnum text-fg">
              <span className="dinheiro">{formatCents(g.valorCents)}</span>
            </span>
          </div>
          <div className="my-1.5">
            {/* A barra é o peso: cheia seria a carteira toda. */}
            <Barra valor={g.pesoPct} max={100} apagada={g.porClassificar} />
          </div>
          <div className="flex items-baseline justify-between gap-3 text-xs text-fg-muted">
            <span className="tnum">
              {umaCasa(g.pesoPct)}% da carteira · {quantos(g.posicoes.length, "investimento")}
            </span>
            {g.ganhoPct !== null ? <Ganho pct={g.ganhoPct} /> : null}
          </div>
          {/*
            O peso que se decidiu dar, por baixo do peso que ficou. Só aparece
            quando os dois se afastam de forma que muda a leitura: iguais, é
            ruído; a três pontos de distância, é a diferença entre uma escolha
            e uma consequência.
          */}
          {g.pesoDoReforcoPct !== null && Math.abs(g.pesoDoReforcoPct - g.pesoPct) >= 3 ? (
            <p className="mt-1 text-xs text-fg-muted">
              Do dinheiro que entrou, {umaCasa(g.pesoDoReforcoPct)}% foi para {sujeito(g)}: hoje
              pesa {g.pesoDoReforcoPct < g.pesoPct ? "mais" : "menos"} do que isso.
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
