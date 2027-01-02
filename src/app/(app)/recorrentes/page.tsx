import { redirect } from "next/navigation";
import { getSpaceContext } from "@/lib/space";
import { getRepository } from "@/lib/data";
import { generateDueRecurring } from "@/lib/services/recurring-service";
import { enumerateDue, formatCents, hojeEmPortugal, type Frequency } from "@/lib/domain";
import { estadoDaRecorrente, somaPorMes } from "@/lib/domain/recorrentes-por-mes";
import { diaPorExtenso } from "@/lib/datas-por-extenso";
import { quantos } from "@/lib/texto";
import type { ExemploDeRecorrente } from "@/components/AddRecurringForm";
import { AvisoAqui, ComAvisos } from "@/components/AvisoGravado";
import { NovaRecorrente } from "@/components/NovaRecorrente";
import { RecurringTemplates, type TemplateItem } from "@/components/RecurringTemplates";
import { PendingRecurring, type PendingItem } from "@/components/PendingRecurring";
import { Cabecalho } from "@/components/ui/Cabecalho";
import { ComoSeCalcula } from "@/components/ui/ComoSeCalcula";
import { Vazio } from "@/components/ui/Vazio";

export const metadata = { title: "Recorrentes · Rachar" };
export const dynamic = "force-dynamic";

const CADENCIA: Record<Frequency, string> = {
  weekly: "Todas as semanas",
  monthly: "Todos os meses",
  yearly: "Todos os anos",
};

const EXEMPLOS: ExemploDeRecorrente[] = [
  { description: "Renda", valueType: "fixed" },
  { description: "Luz", valueType: "variable" },
  { description: "Internet", valueType: "fixed" },
  { description: "Condomínio", valueType: "fixed" },
];

const ORDEM = { ativa: 0, pausa: 1, terminada: 2 } as const;

export default async function RecorrentesPage() {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") redirect("/despesas");

  // Materialização preguiçosa: gera as ocorrências em atraso (idempotente).
  await generateDueRecurring(ctx.space.id);

  const repo = getRepository();
  const [templates, categories, expenses] = await Promise.all([
    repo.listRecurring(ctx.space.id),
    repo.listCategories(ctx.space.id),
    repo.listExpenses({ spaceId: ctx.space.id, viewerId: ctx.viewerMemberId }),
  ]);

  const nameOf = (id: string) => ctx.members.find((m) => m.id === id)?.name ?? id;
  const catName = (id?: string | null) => categories.find((c) => c.id === id)?.name ?? null;
  const today = hojeEmPortugal();

  const pending: PendingItem[] = expenses
    .filter((e) => e.origin === "recurring" && e.status === "pending")
    .map((e) => ({
      id: e.id,
      description: e.description,
      dia: diaPorExtenso(e.transactionDate, today),
      payerName: nameOf(e.payerId),
      estimate: e.amountCents > 0 ? (e.amountCents / 100).toFixed(2).replace(".", ",") : "",
    }));

  // A divisão é sempre entre os participantes plenos.
  const fullMemberIds = ctx.fullMembers.map((m) => m.id);

  const items: TemplateItem[] = templates.map((t) => {
    // Deteta o tipo de divisão para pré-preencher a edição
    // (PERCENT com um membro a 100% e os restantes a 0% = "só de uma pessoa").
    let splitType: "EQUAL" | "PERCENT" | "SOLE" = t.split.type === "PERCENT" ? "PERCENT" : "EQUAL";
    let soleId = fullMemberIds[0] ?? "";
    if (t.split.type === "PERCENT") {
      const weights = t.split.weights ?? {};
      const at100 = fullMemberIds.filter((id) => (weights[id] ?? 0) === 100);
      const rest = fullMemberIds.filter((id) => (weights[id] ?? 0) !== 100);
      if (at100.length === 1 && rest.every((id) => (weights[id] ?? 0) === 0)) {
        splitType = "SOLE";
        soleId = at100[0]!;
      }
    }
    const percentA =
      t.split.type === "PERCENT" ? (t.split.weights?.[fullMemberIds[0] ?? ""] ?? 50) : 50;

    const estado = estadoDaRecorrente(t, today);

    return {
      id: t.id,
      description: t.description,
      // dinheiro: o RecurringTemplates tapa este rótulo onde o desenha.
      amountLabel: t.valueType === "variable"
        ? (t.amountCents ? `cerca de ${formatCents(t.amountCents)}` : null)
        : formatCents(t.amountCents ?? 0),
      frequencyLabel: CADENCIA[t.frequency],
      nextDate: t.nextDate,
      endDate: t.endDate,
      proximoDia: diaPorExtenso(t.nextDate, today),
      ultimoDia: t.endDate ? diaPorExtenso(t.endDate, today) : null,
      estado,
      payerName: nameOf(t.payerId),
      categoryName: catName(t.categoryId),
      divisao:
        splitType === "SOLE"
          ? `só de ${nameOf(soleId)}`
          : splitType === "EQUAL"
            ? ctx.fullMembers.length === 2 ? "a meias" : "em partes iguais"
            : Object.entries(t.split.weights ?? {})
                .filter(([, peso]) => peso > 0)
                .map(([id, peso]) => `${peso}% ${nameOf(id)}`)
                .join(", "),
      emFalta:
        estado === "pausa"
          ? enumerateDue({
              nextDate: t.nextDate,
              anchorDay: t.anchorDay,
              frequency: t.frequency,
              asOf: today,
              endDate: t.endDate,
            }).occurrences.length
          : 0,
      edit: {
        description: t.description,
        amount: t.amountCents ? (t.amountCents / 100).toFixed(2).replace(".", ",") : "",
        valueType: t.valueType,
        frequency: t.frequency,
        nextDate: t.nextDate,
        endDate: t.endDate ?? "",
        categoryId: t.categoryId ?? "",
        payerId: t.payerId,
        splitType,
        percentA,
        soleId,
      },
    };
  });

  items.sort(
    (a, b) => ORDEM[a.estado] - ORDEM[b.estado] || a.nextDate.localeCompare(b.nextDate),
  );

  const soma = somaPorMes(templates, today);
  const paradas = items.filter((t) => t.estado !== "ativa").length;
  const formulario = {
    categories: categories.map((c) => ({ id: c.id, name: c.name, icon: c.icon })),
    members: ctx.fullMembers.map((m) => ({ id: m.id, name: m.name })),
    currentMemberId: ctx.viewerMemberId,
    today,
  };

  return (
    <ComAvisos>
      <div className="space-y-6">
        <Cabecalho
          titulo="Recorrentes"
          frase="Despesas que se repetem e que a app cria por ti na data certa."
          acoes={<NovaRecorrente {...formulario} />}
        />
        <AvisoAqui lugar="topo" />

        <PendingRecurring items={pending} />

        <div className={items.length > 0 ? "duas-colunas" : ""}>
          {/* Primeiro no telemóvel, ao lado no computador. */}
          {items.length > 0 ? (
            <section className="card p-5 sm:p-6 xl:order-last" aria-labelledby="soma-por-mes">
              <h2 id="soma-por-mes" className="eyebrow">O que se repete soma, por mês</h2>
              <p className="mt-1 font-display text-4xl font-semibold tracking-tight tnum">
                <span className="dinheiro">{formatCents(soma.totalCents)}</span>
              </p>
              <p className="mt-2 text-sm leading-relaxed text-fg-muted">
                {soma.contadas === 0 ? (
                  "Nenhuma está a contar agora."
                ) : soma.estimadoCents > 0 ? (
                  <>
                    <span className="dinheiro text-fg">{formatCents(soma.certoCents)}</span> certos e
                    cerca de <span className="dinheiro text-fg">{formatCents(soma.estimadoCents)}</span>{" "}
                    que variam.
                  </>
                ) : soma.semEstimativa === 0 ? (
                  "Tudo em valores fixos."
                ) : (
                  "Só os valores fixos."
                )}
              </p>
              {soma.semEstimativa > 0 ? (
                <p className="mt-2 text-sm leading-relaxed text-fg">
                  Falta contar {quantos(soma.semEstimativa, "despesa variável", "despesas variáveis")} sem
                  estimativa. Edita {soma.semEstimativa === 1 ? "essa linha" : "essas linhas"} para dar
                  um valor aproximado.
                </p>
              ) : null}
              <ComoSeCalcula className="mt-1">
                <p>
                  As anuais contam um doze avos por mês, e as semanais contam 52 semanas a dividir por
                  12. As que variam entram pela estimativa que lhes deste.
                </p>
                <p>É o valor inteiro de cada despesa, antes de a dividir entre vocês.</p>
                {paradas > 0 ? <p>As que estão em pausa ou terminadas não contam.</p> : null}
              </ComoSeCalcula>
            </section>
          ) : null}

          <RecurringTemplates
            items={items}
            categories={formulario.categories}
            members={formulario.members}
            vazio={
              <Vazio icone="repetir" titulo="O que pagas todos os meses?">
                <p>
                  Diz uma vez e deixas de a registar à mão. As de valor fixo entram sozinhas; nas que
                  variam, só dizes quanto foi. Começa por uma destas:
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {EXEMPLOS.map((e) => (
                    <NovaRecorrente
                      key={e.description}
                      {...formulario}
                      botao={e.description}
                      classe="btn-secondary"
                      exemplo={e}
                    />
                  ))}
                </div>
              </Vazio>
            }
          />
        </div>
      </div>
    </ComAvisos>
  );
}
