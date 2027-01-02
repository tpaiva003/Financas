import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { isAdmin, householdUsers } from "@/lib/users";
import { getRepository } from "@/lib/data";
import type { SpaceSummary } from "@/lib/data";
import { FUSO, type Crescimento as CrescimentoData } from "@/lib/domain";
import { conclusaoDaPlataforma } from "@/lib/resumo-da-plataforma";
import { quantos } from "@/lib/texto";
import { InviteUserForm } from "@/components/InviteUserForm";
import { AccountRow } from "@/components/AccountRow";
import { QuoteDiagnostic } from "@/components/QuoteDiagnostic";
import { PlataformaGrupo, PlataformaSeccao } from "@/components/PlataformaSeccao";
import { PlataformaGrafico } from "@/components/PlataformaGrafico";
import { Cabecalho } from "@/components/ui/Cabecalho";
import { ComoSeCalcula } from "@/components/ui/ComoSeCalcula";
import { Folha } from "@/components/ui/Folha";

export const metadata = { title: "Plataforma · Rachar" };
export const dynamic = "force-dynamic";

/**
 * Consola do dono da plataforma.
 *
 * Mostra a saúde do serviço, quantas contas, quantos ambientes, onde há
 * movimento, e NÃO mostra o conteúdo de ninguém: nem descrições, nem valores,
 * nem saldos. É de propósito. Gerir a plataforma não é o mesmo que ler as
 * contas de quem a usa, e a app não deve tornar a segunda coisa fácil só
 * porque a primeira é legítima.
 */
export default async function PlataformaPage() {
  const user = await requireUser();
  if (!isAdmin(user.id)) redirect("/dashboard");

  // Se falhar por inteiro, dizemos porquê. É um ecrã só do admin: esconder o
  // motivo só torna o problema mais difícil de resolver.
  let stats;
  let failure: string | null = null;
  try {
    stats = await getRepository().getPlatformStats();
  } catch (e) {
    failure = e instanceof Error ? e.message : String(e);
  }

  if (!stats) {
    return (
      <div className="space-y-6">
        <Cabecalho titulo="Plataforma" />
        <div role="alert" className="card space-y-2 p-5 text-sm">
          <p className="text-fg">Não consegui ler os números da plataforma.</p>
          {failure ? <p className="break-words font-mono text-xs text-fg-muted">{failure}</p> : null}
          <p className="text-fg-muted">
            Se for passageiro, recarregar resolve. O resto da app não é afetado.
          </p>
        </div>
      </div>
    );
  }

  // `null` é "não consegui ler", e nunca "não há": são respostas opostas.
  const [contas, fila] = await Promise.all([
    getRepository().listAppUsers().catch(() => null),
    // Quem espera primeiro aparece primeiro: a ordem de chegada é a promessa
    // que a fila faz.
    getRepository().listWaitlist().catch(() => null),
  ]);
  const porConvidar = (fila ?? []).filter((w) => !w.invitedAt).length;
  const cutoff = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);

  const falhas = [
    ...stats.warnings,
    ...(contas === null ? ["A lista de contas não foi lida."] : []),
    ...(fila === null ? ["A fila de espera não foi lida."] : []),
  ];

  // As contas base (allow-list) não vivem na tabela de contas: somam-se.
  const totalDeContas =
    stats.accountCount === null ? null : stats.accountCount + householdUsers().length;
  const mes = stats.crescimento?.janelas.find((j) => j.dias === 30);
  const ativos = mes ? mes.ambientesAtivos : stats.activeSpaces;

  /**
   * Tudo o que entrou na app: despesas mais o que cada funcionalidade criou.
   *
   * `null` quando não se conseguiu ler as despesas: somar zero a essa parte
   * daria um total mais pequeno do que o real com ar de facto, que é pior do
   * que um traço.
   */
  const registosTotais =
    stats.expenseCount === null
      ? null
      : stats.expenseCount + stats.features.reduce((t, f) => t + f.records, 0);

  return (
    <div className="space-y-6">
      <Cabecalho
        titulo="Plataforma"
        frase={conclusaoDaPlataforma({
          ativos,
          ambientes: stats.spaceCount,
          leiturasFalhadas: falhas.length,
        })}
        acoes={
          <Folha botao="Convidar alguém" titulo="Convidar para a app" classeDoBotao="btn-primary">
            <InviteUserForm />
          </Folha>
        }
      />

      {/*
        O que não foi possível ler fica à vista, e nunca dentro de uma secção
        fechada: quem olha para os números de baixo não tem como saber que um
        deles veio a menos.
      */}
      {falhas.length > 0 ? (
        <div role="status" className="rounded-2xl border border-warn/40 bg-warn/10 p-4 text-sm text-fg sm:px-5">
          <p className="font-medium">Alguns números não vieram desta vez.</p>
          <ul className="mt-1 space-y-0.5 break-words text-[0.8125rem] text-fg-muted">
            {falhas.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
          <p className="mt-2 text-[0.8125rem] text-fg-muted">
            Costuma ser passageiro: recarrega a página. Os números que aparecem estão certos.
          </p>
        </div>
      ) : null}

      <dl className="card grid grid-cols-2 gap-x-4 gap-y-5 p-4 sm:p-5 md:grid-cols-4">
        <Numero
          nome="Contas"
          valor={totalDeContas}
          nota={porConvidar > 0 ? `${quantos(porConvidar, "pessoa")} à espera de convite` : undefined}
        />
        <Numero nome="Ambientes ativos" valor={ativos} nota="nos últimos 30 dias" />
        <Numero nome="Despesas" valor={stats.expenseCount} />
        <Numero
          nome="Registos ao todo"
          valor={registosTotais}
          nota={
            stats.spaceCount && registosTotais !== null
              ? `${Math.round(registosTotais / stats.spaceCount).toLocaleString("pt-PT")} por ambiente`
              : undefined
          }
        />
      </dl>

      {stats.crescimento ? <Crescimento c={stats.crescimento} /> : null}

      {/*
        Daqui para baixo é tudo fechado. Numa consola procura-se quase sempre
        UMA coisa, e cada cabeçalho traz o número que se procuraria lá dentro.
      */}
      <PlataformaGrupo titulo="Quem usa">
        <PlataformaSeccao
          titulo="Contas convidadas"
          resumo={contas === null ? "Não foi lido" : contas.length === 0 ? "Nenhuma" : quantos(contas.length, "conta")}
          nota="As contas base vêm das variáveis de ambiente e não se removem aqui."
        >
          {contas === null ? (
            <NaoLido />
          ) : contas.length === 0 ? (
            <p className="text-sm text-fg-muted">Ainda não convidaste ninguém.</p>
          ) : (
            <ul className="divide-y divide-hair2">
              {contas.map((a) => (
                <AccountRow key={a.id} account={a} />
              ))}
            </ul>
          )}
        </PlataformaSeccao>

        <PlataformaSeccao
          titulo="Fila de espera"
          resumo={
            fila === null
              ? "Não foi lido"
              : porConvidar > 0
                ? `${quantos(porConvidar, "pessoa")} por convidar`
                : "Ninguém por convidar"
          }
          nota="Quem pediu para entrar pela página pública. Convida com o mesmo email, e a fila marca sozinha que o convite saiu."
        >
          {fila === null ? (
            <NaoLido />
          ) : fila.length === 0 ? (
            <p className="text-sm text-fg-muted">Ninguém na fila.</p>
          ) : (
            <ul className="divide-y divide-hair2">
              {fila.map((w) => (
                <li key={w.email} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="break-words text-sm text-fg">{w.name || w.email}</p>
                    <p className="break-words text-[0.8125rem] text-fg-muted">
                      {w.name ? `${w.email} · ` : ""}
                      {w.invitedAt ? `convite enviado a ${data(w.invitedAt)}` : `desde ${data(w.createdAt)}`}
                      {w.source ? ` · ${w.source}` : ""}
                    </p>
                  </div>
                  {w.invitedAt ? null : (
                    <Folha
                      botao="Convidar"
                      rotulo={`Convidar ${w.name || w.email}`}
                      titulo="Convidar para a app"
                      classeDoBotao="btn-secondary shrink-0"
                    >
                      <InviteUserForm defaultName={w.name ?? ""} defaultEmail={w.email} />
                    </Folha>
                  )}
                </li>
              ))}
            </ul>
          )}
        </PlataformaSeccao>

        <PlataformaSeccao titulo="Ambientes" resumo={quantos(stats.spaces.length, "ambiente")}>
          {stats.spaces.length === 0 ? (
            <p className="text-sm text-fg-muted">Ainda não há ambientes.</p>
          ) : (
            <Ambientes spaces={stats.spaces} cutoff={cutoff} />
          )}
        </PlataformaSeccao>
      </PlataformaGrupo>

      {stats.features.length > 0 || stats.templates.length > 0 ? (
        <PlataformaGrupo titulo="O que se usa">
          {stats.features.length > 0 ? (
            <PlataformaSeccao
              titulo="Partes da app"
              resumo={`${stats.features.filter((f) => f.spaces > 0).length} de ${stats.features.length} com uso`}
              nota="Em quantos ambientes cada parte é usada. A ordem é por ambientes e não por registos."
            >
              <Funcionalidades features={stats.features} ambientes={stats.spaces.length} />
            </PlataformaSeccao>
          ) : null}
          {stats.templates.length > 0 ? (
            <PlataformaSeccao
              titulo="Bancos aprendidos"
              resumo={quantos(stats.templates.length, "formato")}
              nota="Formatos que alguém ensinou à app. Cada um serve toda a gente daí em diante."
            >
              <ul className="divide-y divide-hair2">
                {stats.templates.map((t) => (
                  <li key={t.label} className="flex items-baseline justify-between gap-3 py-2.5 text-sm">
                    <span className="min-w-0 break-words text-fg">{t.label}</span>
                    <span className="shrink-0 text-[0.8125rem] text-fg-muted">
                      {quantos(t.uses, "utilização", "utilizações")}
                    </span>
                  </li>
                ))}
              </ul>
            </PlataformaSeccao>
          ) : null}
        </PlataformaGrupo>
      ) : null}

      <PlataformaGrupo titulo="Diagnóstico">
        <PlataformaSeccao
          titulo="As cotações funcionam?"
          resumo="Testar as fontes de preços"
          nota="Pergunta a cada fonte pelos índices de referência e pelos símbolos registados nos investimentos, e diz o que se passa com cada um."
        >
          <QuoteDiagnostic />
        </PlataformaSeccao>
      </PlataformaGrupo>

      <p className="text-[0.8125rem] text-fg-muted">
        Aqui só se veem contagens e datas. Nunca as despesas, os valores ou os saldos de ninguém.
      </p>
    </div>
  );
}

const data = (iso: string) => new Date(iso).toLocaleDateString("pt-PT", { timeZone: FUSO });

function NaoLido() {
  return <p className="text-sm text-fg-muted">Não consegui ler esta lista. Não quer dizer que esteja vazia.</p>;
}

/**
 * Que fatia dos ambientes usa cada parte da app.
 *
 * **A barra é sobre ambientes, não sobre registos.** Uma funcionalidade com dez
 * mil linhas num único ambiente e outra com dez linhas em cinco ambientes: a
 * segunda é a que está a pegar. Contar registos punha a primeira em primeiro
 * lugar e mandava manter o que só uma pessoa usa.
 *
 * O número de registos vai ao lado, porque também diz alguma coisa — mas não
 * manda na ordem nem no desenho.
 */
function Funcionalidades({
  features,
  ambientes,
}: {
  features: { id: string; label: string; spaces: number; records: number }[];
  ambientes: number;
}) {
  const base = Math.max(1, ambientes);
  const ordenadas = [...features].sort((a, b) => b.spaces - a.spaces || b.records - a.records);

  return (
    <ul className="space-y-4">
      {ordenadas.map((f) => {
        const pct = Math.round((f.spaces / base) * 100);
        return (
          <li key={f.id}>
            <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="text-sm text-fg">{f.label}</span>
              <span className="text-[0.8125rem] text-fg-muted">
                {f.spaces === 0
                  ? "ninguém usa"
                  : `${f.spaces} de ${quantos(ambientes, "ambiente")} · ${quantos(f.records, "registo")}`}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-panel2">
              {f.spaces > 0 ? (
                <div className="h-full rounded-full bg-marca" style={{ width: `${Math.max(2, pct)}%` }} />
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Nomes curtos para as etiquetas de cada ambiente. */
const FEATURE_LABELS: Record<string, string> = {
  patrimonio: "património",
  investimentos: "investimentos",
  rendimentos: "rendimentos",
  recorrentes: "recorrentes",
  importacoes: "importações",
  metas: "metas",
};

/**
 * Se isto está a aumentar, ou parado.
 *
 * **O total sozinho não responde a isso.** Quarenta ambientes é o mesmo número
 * quer tenham chegado todos no mês passado quer nenhum apareça desde o Natal, e
 * são situações opostas. Aqui mostra-se o que entrou, quando, e quantos
 * voltaram.
 *
 * **Contagens à frente, percentagens só quando a base as aguenta.** "100% de
 * retenção" com um ambiente elegível é verdade e não quer dizer nada; "2 de 3"
 * ninguém confunde com uma tendência.
 */
function Crescimento({ c }: { c: CrescimentoData }) {
  return (
    <section>
      <h2 className="label">Está a crescer?</h2>
      <div className="card p-4 sm:p-5">
        <div className="grid gap-x-8 gap-y-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          {/* A série mês a mês, com os meses vazios incluídos: um buraco é
              informação, e saltá-lo desenha uma linha contínua por cima de dois
              meses parados. */}
          <div className="min-w-0">
            <PlataformaGrafico meses={c.meses} />
          </div>

          <ul className="divide-y divide-hair2">
            {c.janelas.map((j) => (
              <li key={j.dias} className="py-2.5 first:pt-0">
                <p className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="text-fg-muted">Últimos {j.dias} dias</span>
                  <span className="font-medium text-fg">
                    {quantos(j.ambientesAtivos, "ambiente ativo", "ambientes ativos")}
                  </span>
                </p>
                <p className="mt-0.5 text-[0.8125rem] text-fg-muted">
                  {quantos(j.contasNovas, "conta nova", "contas novas")},{" "}
                  {quantos(j.ambientesNovos, "ambiente novo", "ambientes novos")},{" "}
                  {quantos(j.registosNovos, "registo")}
                </p>
              </li>
            ))}
            <Proporcao
              nome="Voltaram"
              p={c.retencao}
              nota="Ambientes com mais de 30 dias que registaram alguma coisa no último mês"
            />
            <Proporcao
              nome="Arrancaram"
              p={c.ativacao}
              nota="Ambientes com mais de uma semana que usaram a app nos primeiros sete dias"
            />
            <li className="py-2.5">
              <p className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-fg-muted">Nunca registaram nada</span>
                <span className="font-medium text-fg">{quantos(c.semQualquerRegisto, "ambiente")}</span>
              </p>
            </li>
          </ul>
        </div>
        <ComoSeCalcula titulo="O que conta como uso" className="mt-3">
          <p>
            Um registo conta no dia em que entrou na app, e não na data da compra. Quem importa dois
            anos de extrato numa noite fez uma noite de uso, não dois anos.
          </p>
        </ComoSeCalcula>
      </div>
    </section>
  );
}

function Proporcao({
  nome,
  p,
  nota,
}: {
  nome: string;
  p: { de: number; quantos: number; pct: number | null };
  nota: string;
}) {
  return (
    <li className="py-2.5">
      <p className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-fg-muted">{nome}</span>
        {/* Com base pequena vai só o número em bruto, que ninguém confunde com
            uma tendência. Ver o cabeçalho do domínio. */}
        <span className="text-right font-medium text-fg">
          {p.de === 0
            ? "Cedo para saber"
            : `${p.quantos} de ${p.de}${p.pct !== null ? ` (${p.pct}%)` : ""}`}
        </span>
      </p>
      <p className="mt-0.5 text-[0.8125rem] text-fg-muted">{nota}</p>
    </li>
  );
}

function Numero({ nome, valor, nota }: { nome: string; valor: number | null; nota?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[0.8125rem] text-fg-muted">{nome}</dt>
      <dd>
        {valor === null ? (
          <span className="text-sm text-fg-muted">Não foi lido</span>
        ) : (
          <span className="font-display text-2xl font-semibold tracking-tight tnum text-fg">
            {valor.toLocaleString("pt-PT")}
          </span>
        )}
        {nota ? <span className="block text-[0.8125rem] text-fg-muted">{nota}</span> : null}
      </dd>
    </div>
  );
}

/**
 * Cada ambiente com contagens e datas, nunca com o que lá está.
 *
 * Tabela no computador, onde se comparam colunas; no telemóvel, uma linha por
 * ambiente, porque cinco colunas em 360 píxeis não se leem.
 */
function Ambientes({ spaces, cutoff }: { spaces: SpaceSummary[]; cutoff: string }) {
  const ativo = (s: SpaceSummary) => s.lastActivity !== null && s.lastActivity >= cutoff;
  const ultima = (s: SpaceSummary) => (s.lastActivity ? data(s.lastActivity) : "sem despesas");
  const partes = (s: SpaceSummary) => s.features.map((f) => FEATURE_LABELS[f] ?? f).join(", ");

  return (
    <>
      <table className="hidden w-full text-sm md:table">
        <thead>
          <tr className="text-left text-[0.8125rem] text-fg-muted">
            <th scope="col" className="pb-2 font-medium">Ambiente</th>
            <th scope="col" className="pb-2 pl-4 text-right font-medium">Pessoas</th>
            <th scope="col" className="pb-2 pl-4 text-right font-medium">Despesas</th>
            <th scope="col" className="pb-2 pl-4 text-right font-medium">Última despesa</th>
            <th scope="col" className="pb-2 pl-4 text-right font-medium">Criado</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-hair2 border-t border-hair2">
          {spaces.map((s) => (
            <tr key={s.id} className="align-top">
              <th scope="row" className="break-words py-2.5 text-left font-medium text-fg">
                {s.name}
                {ativo(s) ? <span className="chip ml-2 font-normal">ativo</span> : null}
                {s.features.length > 0 ? (
                  <span className="block text-[0.8125rem] font-normal text-fg-muted">{partes(s)}</span>
                ) : null}
              </th>
              <td className="py-2.5 pl-4 text-right tnum text-fg">{s.memberCount}</td>
              <td className="py-2.5 pl-4 text-right tnum text-fg">{s.expenseCount}</td>
              <td className="whitespace-nowrap py-2.5 pl-4 text-right tnum text-fg-muted">{ultima(s)}</td>
              <td className="whitespace-nowrap py-2.5 pl-4 text-right tnum text-fg-muted">{data(s.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <ul className="divide-y divide-hair2 md:hidden">
        {spaces.map((s) => (
          <li key={s.id} className="py-2.5 text-[0.8125rem] text-fg-muted">
            <p className="break-words text-sm font-medium text-fg">
              {s.name}
              {ativo(s) ? <span className="chip ml-2 font-normal">ativo</span> : null}
            </p>
            <p className="mt-0.5">
              {quantos(s.memberCount, "pessoa")}, {quantos(s.expenseCount, "despesa")}
            </p>
            <p>
              {s.lastActivity ? `Última despesa a ${ultima(s)}` : "Sem despesas"}, criado a{" "}
              {data(s.createdAt)}
            </p>
            {s.features.length > 0 ? <p>Usa {partes(s)}</p> : null}
          </li>
        ))}
      </ul>
    </>
  );
}
