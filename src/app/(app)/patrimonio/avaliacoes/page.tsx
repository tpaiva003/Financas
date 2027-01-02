import { redirect } from "next/navigation";
import Link from "next/link";
import { getSpaceContext } from "@/lib/space";
import { getRepository } from "@/lib/data";
import { ETAPAS, ETAPA_EXPLICACAO, ETAPA_LABEL, hojeEmPortugal, montarFunil, type AvaliacaoResumo } from "@/lib/domain";
import { lerFase } from "@/lib/funil-ecra";
import { resumoAnexosAvailable } from "@/lib/services/ia-disponivel";
import { DescobrirMarcas } from "@/components/DescobrirMarcas";
import { FunilAvaliacoes } from "@/components/FunilAvaliacoes";
import { NovaAvaliacao } from "@/components/NovaAvaliacao";
import type { AnexoAvaliacaoView } from "@/components/AvaliacaoAnexos";
import { Cabecalho } from "@/components/ui/Cabecalho";
import { Vazio } from "@/components/ui/Vazio";

export const metadata = { title: "Funil de avaliação · Rachar" };
export const dynamic = "force-dynamic";

/**
 * Onde é que cada empresa estudada está.
 *
 * **É a metade que faltava à calculadora.** Um DCF sozinho não decide nada; o
 * que decide é o que se faz a seguir, e é aí que uma folha de cálculo falha — o
 * estudo fica no ficheiro, a decisão fica na cabeça, e três meses depois já
 * ninguém sabe se aquela empresa foi descartada por cara, por má, ou se só ficou
 * por rever.
 */
export default async function Page({
  searchParams,
}: {
  searchParams?: { fase?: string | string[] };
}) {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") redirect("/despesas");

  const repo = getRepository();
  // As tabelas podem não existir ainda (migrações 0037/0038 por correr). Um ecrã
  // vazio é melhor do que um erro, e a página diz o que fazer.
  const [guardadas, anexos] = await Promise.all([
    repo.listValuations(ctx.space.id).catch(() => []),
    repo.listValuationAttachments(ctx.space.id).catch(() => []),
  ]);

  const resumos: AvaliacaoResumo[] = guardadas.map((v) => ({
    id: v.id,
    simbolo: v.symbol,
    nome: v.name,
    etapa: v.stage,
    data: v.studyDate,
    dataDoEstudo: v.valuedAt,
    precoPonderadoCents: v.weightedPriceCents,
    precoNaAlturaCents: v.priceAtStudyCents,
    moeda: v.currency,
    upsidePct: v.upsidePct,
    notas: v.notes,
    logoDomain: v.logoDomain,
    resumoIa: v.aiSummary,
    resumoIaEm: v.aiSummaryAt,
  }));

  const hoje = hojeEmPortugal();
  const funil = montarFunil(resumos, hoje);

  // Só os que chegaram mesmo ao Storage: uma linha em `a-enviar` é um envio que
  // falhou, e prometer um ficheiro que não está lá é pior do que não o listar.
  const porAvaliacao: Record<string, AnexoAvaliacaoView[]> = {};
  for (const a of anexos) {
    if (a.status !== "pronto") continue;
    (porAvaliacao[a.valuationId] ??= []).push({
      id: a.id,
      fileName: a.fileName,
      sizeBytes: a.sizeBytes,
    });
  }

  const semEmpresas = funil.length === 0;
  const avaliar = (
    <Link href="/patrimonio/dcf" className="btn-secondary">
      <span>
        Avaliar<span className="max-sm:sr-only"> uma empresa</span>
      </span>
    </Link>
  );

  return (
    <div className="space-y-6">
      <Cabecalho
        titulo="Funil"
        frase="As empresas que andas a seguir, e em que ponto está a decisão de cada uma."
        acoes={
          semEmpresas ? undefined : (
            <>
              <NovaAvaliacao hoje={hoje} />
              {avaliar}
            </>
          )
        }
      />

      {semEmpresas ? (
        <Vazio
          icone="filtros"
          titulo="Aponta a primeira empresa"
          acao={
            <>
              <NovaAvaliacao hoje={hoje} />
              {avaliar}
            </>
          }
        >
          <p>
            Ouviste falar de uma empresa e queres voltar a ela? Aponta o nome. Depois vai passando
            de fase, e daqui a seis meses ainda sabes porque a compraste ou puseste de lado.
          </p>
          <ol className="mt-5 space-y-2.5 text-left">
            {ETAPAS.map((e, i) => (
              <li key={e} className="flex gap-3">
                <span
                  aria-hidden
                  className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-marca/15 font-mono text-xs text-marca-tinta"
                >
                  {i + 1}
                </span>
                <span className="min-w-0">
                  <span className="font-medium text-fg">{ETAPA_LABEL[e]}.</span> {ETAPA_EXPLICACAO[e]}
                </span>
              </li>
            ))}
          </ol>
        </Vazio>
      ) : (
        <FunilAvaliacoes
          funil={funil}
          fase={lerFase(searchParams?.fase)}
          anexosPorAvaliacao={porAvaliacao}
          podeResumir={resumoAnexosAvailable()}
        />
      )}

      {/* Para as linhas que ficaram sem marca: o logo descobre-se sozinho. */}
      {funil.some((a) => !a.logoDomain) ? <DescobrirMarcas alvo="funil" /> : null}
    </div>
  );
}
