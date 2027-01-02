import { redirect } from "next/navigation";
import { getSpaceContext } from "@/lib/space";
import { getRepository } from "@/lib/data";
import { ImportWizard } from "@/components/ImportWizard";
import { ImportReminders } from "@/components/ImportReminders";
import { HistoricoDeImportacoes } from "@/components/importar/HistoricoDeImportacoes";
import { Cabecalho } from "@/components/ui/Cabecalho";
import { getAllReminders } from "@/lib/services/reminder-service";
import { IMPORT_SOURCES } from "@/lib/import/types";

export const metadata = { title: "Importar extrato · Rachar" };
export const dynamic = "force-dynamic";

export default async function ImportarPage() {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") redirect("/despesas");

  const repo = getRepository();
  // Como se pode importar para qualquer ambiente, o histórico mostra todos.
  const perSpace = await Promise.all(
    ctx.spaces.map((s) =>
      repo
        .listImportBatches(s.id)
        // A tabela pode não existir se a migração não estiver aplicada.
        .catch(() => [])
        .then((list) => list.map((b) => ({ batch: b, spaceName: s.name }))),
    ),
  );
  const batches = perSpace
    .flat()
    .sort((a, b) => (a.batch.createdAt < b.batch.createdAt ? 1 : -1));

  const reminders = await getAllReminders(ctx.spaces.map((s) => ({ id: s.id, name: s.name })));

  const sourceLabel = (id: string) =>
    IMPORT_SOURCES.find((s) => s.id === id)?.label ?? id;

  const ultimoBanco = batches.find(({ batch }) => batch.createdBy === ctx.user.id)?.batch.source;

  return (
    <div className="space-y-6">
      <Cabecalho
        titulo="Importar extrato"
        frase="Põe semanas de despesas em dia com o ficheiro do banco. O que já está registado não se repete."
      />

      <ImportWizard
        spaces={ctx.spaces.map((s) => ({ id: s.id, name: s.name }))}
        currentSpaceId={ctx.space.id}
        bancoHabitual={IMPORT_SOURCES.find((s) => s.id === ultimoBanco)?.id ?? "activo"}
      >
        <ImportReminders spaces={reminders} />
        <HistoricoDeImportacoes
          importacoes={batches.map(({ batch: b, spaceName }) => ({
            id: b.id,
            spaceId: b.spaceId,
            ambiente: ctx.spaces.length > 1 ? spaceName : null,
            nome: b.fileName || sourceLabel(b.source),
            banco: sourceLabel(b.source),
            createdAt: b.createdAt,
            importadas: b.importedCount,
            ignoradas: b.duplicateCount,
            minha: b.createdBy === ctx.user.id,
          }))}
        />
      </ImportWizard>
    </div>
  );
}
