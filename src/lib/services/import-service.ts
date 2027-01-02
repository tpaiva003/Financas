/**
 * Importação de extratos bancários (REQ-IMP).
 *
 * Fluxo: ficheiro → grelha → mapeamento de colunas → transações normalizadas →
 * dedup por UID estável + sugestão de categoria + aviso de reconciliação com
 * entradas manuais. A confirmação cria as despesas num lote reversível.
 *
 * Invariantes respeitados:
 *  - a mesma transação nunca entra duas vezes (UID estável, ver dedup.ts);
 *  - "quem pagou" é independente de "como se divide";
 *  - a classificação é só uma SUGESTÃO, sempre sobreponível na pré-visualização.
 */

import { quantos } from "@/lib/texto";
import { getRepository } from "@/lib/data";
import { classify, recusaPorLimite, stableUid, suggestReconciliation } from "@/lib/domain";
import type { Split, NormalizedTransaction } from "@/lib/domain";
import {
  detectMapping,
  rowsToTransactions,
  headerFingerprint,
  headerColumns,
} from "@/lib/import/columns";
import type { ColumnMapping, Grid } from "@/lib/import/columns";
import { EscritaIncertaError } from "@/lib/data/repository";
import { emBlocos, LINHAS_POR_BLOCO } from "@/lib/import/blocos";
import { FicheiroRecusado, readUploadToGrid } from "@/lib/import/read-file";
import { naoCabeNoEnvio } from "@/lib/limites-envio.mjs";
import type {
  ImportCommitPayload,
  ImportCommitRow,
  ImportPreview,
  ImportPreviewRow,
  ImportSpaceInfo,
  ImportUnknownSample,
  ManualMapping,
} from "@/lib/import/types";
import type { TargetSpace } from "@/lib/space";

/**
 * Erro de importação. Quando o ficheiro não é reconhecido levamos connosco as
 * primeiras linhas (`sample`) para o utilizador poder indicar as colunas à mão.
 */
export class ImportError extends Error {
  sample?: ImportUnknownSample | null;
  constructor(message: string, sample?: ImportUnknownSample | null) {
    super(message);
    this.sample = sample ?? null;
  }
}

/** Lê o ficheiro e devolve a pré-visualização já deduplicada e classificada. */
export async function buildImportPreview(params: {
  /** Um ou vários extratos, lidos de uma só vez. */
  files: File[];
  source: string;
  account?: string | null;
  /** Ambientes a que o utilizador pertence e onde pode escrever. */
  targets: TargetSpace[];
  /** Ambiente sugerido por omissão para as linhas. */
  defaultSpaceId: string;
  /**
   * Colunas indicadas à mão pelo utilizador, quando a deteção falhou. Ganham a
   * todo o resto: é o utilizador a olhar para o ficheiro.
   */
  manualMapping?: ManualMapping | null;
}): Promise<ImportPreview> {
  const { files, source, account, targets, defaultSpaceId, manualMapping } = params;
  if (targets.length === 0) throw new ImportError("Não tens ambientes onde importar.");

  const usable = files.filter((f) => f && f.size > 0);
  if (usable.length === 0) throw new ImportError("Escolhe pelo menos um ficheiro.");
  const grande = naoCabeNoEnvio(usable);
  if (grande) throw new ImportError(grande);

  const transactions: NormalizedTransaction[] = [];
  /**
   * O UID de cada transação, na mesma ordem do array acima.
   *
   * É calculado aqui, e não mais à frente, porque depende de **em que ficheiro**
   * a linha veio — e depois deste ciclo os ficheiros já estão todos misturados.
   * Ver `uidPorFicheiro`.
   */
  const uids: string[] = [];
  const failed: string[] = [];
  let mappingLabel = "";
  let fingerprint: string | null = null;
  let header: string[] = [];
  let confirmedMapping: ColumnMapping | null = null;
  let templateLabel: string | null = null;
  let unknownSample: { fileName: string; rows: string[][] } | null = null;

  for (const file of usable) {
    let grid;
    try {
      grid = await readUploadToGrid(file);
    } catch (e) {
      // Recusado de propósito: diz-se porquê, em vez de o culpar pelas colunas.
      if (e instanceof FicheiroRecusado) throw new ImportError(`${file.name}: ${e.message}`);
      failed.push(file.name);
      continue;
    }
    let mapping: ColumnMapping | null = null;

    if (manualMapping) {
      // O utilizador já disse quais são as colunas: não adivinhamos nada.
      mapping = { ...manualMapping };
    } else if (grid.length > 0) {
      // Se já alguém confirmou esta estrutura, o mapeamento guardado tem
      // prioridade: foi validado por uma pessoa, a deteção é só um palpite.
      for (let r = 0; r < Math.min(grid.length, 25); r++) {
        const fp = headerFingerprint(grid, r);
        if (!fp) continue;
        const tpl = await getRepository()
          .findImportTemplate(fp)
          .catch(() => null);
        if (tpl) {
          mapping = tpl.mapping as unknown as ColumnMapping;
          templateLabel = tpl.label;
          break;
        }
      }
      mapping = mapping ?? detectMapping(grid);
    }

    if (!mapping) {
      failed.push(file.name);
      // Guardamos a estrutura para o utilizador poder mapear à mão.
      if (grid.length > 0 && !unknownSample) {
        unknownSample = {
          fileName: file.name,
          rows: grid.slice(0, 12).map((r) => r.map((c) => (c ?? "").toString())),
        };
      }
      continue;
    }

    // Estrutura reconhecida: guardamos a impressão digital para poder gravar
    // como template quando o utilizador confirmar que os dados estão certos.
    if (!fingerprint) {
      fingerprint = headerFingerprint(grid, mapping.headerRow);
      header = headerColumns(grid, mapping.headerRow);
      confirmedMapping = mapping;
    }

    const txs = rowsToTransactions(grid, mapping, source, account ?? null);
    if (txs.length === 0) {
      failed.push(file.name);
      continue;
    }

    /**
     * Repetições DENTRO deste ficheiro contam como transações distintas.
     *
     * Dois cafés iguais no mesmo dia no mesmo sítio dão a mesma chave canónica,
     * e antes o segundo desaparecia: o UID já existia, e uma transação a menos
     * é um saldo errado. Entre ficheiros a regra é a oposta — o mesmo movimento
     * em dois extratos que se sobrepõem é o mesmo movimento — e é por isso que
     * a contagem recomeça a cada ficheiro em vez de ser do lote inteiro.
     */
    const uidPorFicheiro = new Map<string, number>();
    for (const tx of txs) {
      const base = stableUid(tx);
      const ocorrencia = uidPorFicheiro.get(base) ?? 0;
      uidPorFicheiro.set(base, ocorrencia + 1);
      uids.push(stableUid(tx, ocorrencia));
    }
    transactions.push(...txs);
    if (!mappingLabel) mappingLabel = describeMapping(grid, mapping);
  }

  if (transactions.length === 0) {
    // Em vez de um beco sem saída, devolvemos a estrutura para o utilizador
    // mapear à mão, é assim que a app aprende bancos novos.
    throw new ImportError(
      manualMapping
        ? "Com essas colunas não consegui ler nenhum movimento. Confere a linha do cabeçalho e as colunas escolhidas."
        : "Não reconheci as colunas deste ficheiro. Indica quais são, em baixo, para eu aprender.",
      unknownSample,
    );
  }

  const repo = getRepository();
  const rules = await repo.listClassificationRules();

  // Recolhe o estado de TODOS os ambientes do utilizador: como cada linha pode
  // ir para um ambiente diferente, o dedup e o aviso de período têm de ser
  // avaliados por ambiente.
  const uidsInFile = new Set(uids);
  const spaces: ImportSpaceInfo[] = await Promise.all(
    targets.map(async (t) => {
      const [uids, cats, expenses] = await Promise.all([
        repo.listExpenseUids(t.space.id),
        repo.listCategories(t.space.id),
        repo.listExpenses({ spaceId: t.space.id, viewerId: t.viewerMemberId }),
      ]);
      const lastExpenseDate = expenses.reduce<string | null>(
        (max, e) =>
          !e.deletedAt && (max === null || e.transactionDate > max) ? e.transactionDate : max,
        null,
      );
      return {
        id: t.space.id,
        name: t.space.name,
        categories: cats.map((c) => ({ id: c.id, name: c.name, icon: c.icon })),
        members: t.fullMembers.map((m) => ({ id: m.id, name: m.name })),
        viewerMemberId: t.viewerMemberId,
        lastExpenseDate,
        // Só a interseção com este ficheiro: mantém o payload pequeno.
        duplicateUids: uids.filter((u) => uidsInFile.has(u.uid)).map((u) => u.uid),
      };
    }),
  );

  // Sugestão de reconciliação com entradas manuais, no ambiente por omissão.
  const defaultTarget = targets.find((t) => t.space.id === defaultSpaceId) ?? targets[0]!;
  const defaultExpenses = await repo.listExpenses({
    spaceId: defaultTarget.space.id,
    viewerId: defaultTarget.viewerMemberId,
  });
  const reconciliations = suggestReconciliation(transactions, defaultExpenses);
  const byUid = new Map(reconciliations.map((r) => [r.uid, r.candidateExpenseId]));
  const expenseById = new Map(defaultExpenses.map((e) => [e.id, e]));

  // O mesmo UID visto outra vez só pode vir de OUTRO ficheiro do lote — dentro
  // de cada ficheiro as ocorrências já foram numeradas e são todas distintas.
  // Aí sim é o mesmo movimento em dois extratos que se sobrepõem.
  const jaVisto = new Set<string>();

  const rows: ImportPreviewRow[] = transactions.map((tx, i) => {
    const uid = uids[i]!;
    const repeatedInFile = jaVisto.has(uid);
    jaVisto.add(uid);
    const hintExpense = expenseById.get(byUid.get(uid) ?? "");
    return {
      uid,
      description: tx.description,
      transactionDate: tx.transactionDate,
      amountCents: tx.amountCents,
      suggestedCategoryId: classify(tx.description, rules).categoryId ?? null,
      repeatedInFile,
      reconcileHint: hintExpense
        ? {
            expenseId: hintExpense.id,
            description: hintExpense.description,
            date: hintExpense.transactionDate,
          }
        : null,
    };
  });

  return {
    defaultSpaceId: defaultTarget.space.id,
    spaces,
    source,
    fileName: usable.map((f) => f.name).join(", "),
    fileCount: usable.length,
    failedFiles: failed,
    rowCount: transactions.length,
    rows,
    mappingLabel: templateLabel ? `${templateLabel} · ${mappingLabel}` : mappingLabel,
    fingerprint,
    header,
    mapping: confirmedMapping ? { ...confirmedMapping } : null,
    knownTemplate: templateLabel,
    // Só vale a pena propor guardar um template se foi o utilizador a mapear e
    // ainda não conhecíamos esta estrutura.
    manualMapping: Boolean(manualMapping) && !templateLabel,
  };
}

/** Descrição legível do mapeamento detetado, para o utilizador confirmar. */
function describeMapping(grid: Grid, mapping: ColumnMapping): string {
  const header = grid[mapping.headerRow];
  const label = (i: number) => (i >= 0 ? (header?.[i] ?? `coluna ${i + 1}`) : null);
  const amountLabel =
    mapping.amountCol >= 0
      ? `valor: ${label(mapping.amountCol)}${mapping.invertSign ? " (sinal invertido)" : ""}`
      : `débito: ${label(mapping.debitCol)} · crédito: ${label(mapping.creditCol)}`;
  return `data: ${label(mapping.dateCol)} · descrição: ${label(mapping.descriptionCol)} · ${amountLabel}`;
}

/** O que entrou, o que já lá estava e o que ficou por entrar. */
export interface ImportResult {
  imported: number;
  /** Só os ambientes onde entrou alguma coisa. */
  perSpace: { spaceName: string; count: number }[];
  /** Escolhidas que já estavam registadas e não voltaram a entrar. */
  repetidas: number;
  /** Escolhidas que não entraram porque a importação parou. */
  faltam: number;
  /** Do bloco em que a ligação caiu sem se conseguir saber se entrou. */
  porConfirmar: number;
  /** Entraram, mas sem a categoria escolhida: não é (ou já não é) do ambiente. */
  semCategoria: number;
  falhou: boolean;
}

/**
 * Cria as despesas escolhidas. As linhas podem ir para ambientes diferentes:
 * agrupa-se por ambiente e cria-se um lote reversível em cada um.
 *
 * Grava-se em blocos, e cada bloco ou entra inteiro ou não entra. Se um falhar,
 * pára-se ali e devolve-se o que entrou: o que já está gravado fica, e repetir
 * a importação completa o que falta sem duplicar.
 */
export async function commitImport(params: {
  payload: ImportCommitPayload;
  /** Ambientes onde o utilizador pode escrever, já validados. */
  targets: TargetSpace[];
  defaultSpaceId: string;
  userId: string;
}): Promise<ImportResult> {
  const { payload, targets, defaultSpaceId, userId } = params;

  const rows = payload.rows.filter((r) => r.amountCents !== 0);
  if (rows.length === 0) throw new ImportError("Não escolheste nenhuma despesa para importar.");

  const byId = new Map(targets.map((t) => [t.space.id, t]));
  const defaultTarget = byId.get(defaultSpaceId) ?? targets[0];
  if (!defaultTarget) throw new ImportError("Ambiente inválido.");
  // Um destino que não é válido recusa-se. Mandar essas linhas para o ambiente
  // por omissão punha despesas, e saldo, à frente de quem não as devia ver.
  if (rows.some((r) => r.spaceId && !byId.has(r.spaceId))) {
    throw new ImportError(
      "Há despesas com destino a um ambiente onde não podes importar. Não foi importado nada.",
    );
  }

  const defaultMemberIds = defaultTarget.fullMembers.map((m) => m.id);
  if (!defaultMemberIds.includes(payload.payerId)) throw new ImportError("Pagador inválido.");
  const defaultSplit = buildImportSplit(payload, defaultMemberIds);

  // O pagador é uma pessoa, não um id: noutro ambiente é o participante ligado
  // ao mesmo utilizador.
  const payerUserId = defaultTarget.fullMembers.find((m) => m.id === payload.payerId)?.linkedUserId;

  const repo = getRepository();

  const grouped = new Map<string, typeof rows>();
  for (const row of rows) {
    const id = row.spaceId || defaultTarget.space.id;
    const list = grouped.get(id) ?? [];
    list.push(row);
    grouped.set(id, list);
  }

  const resultado: ImportResult = {
    imported: 0,
    perSpace: [],
    repetidas: 0,
    faltam: rows.length,
    porConfirmar: 0,
    semCategoria: 0,
    falhou: false,
  };

  // Antes de gravar seja o que for, vê-se o que já lá está em cada ambiente. É
  // o que permite dizer quantas faltam sem contar as que nunca iam entrar.
  const novasPorAmbiente = new Map<string, typeof rows>();
  // As categorias que cada ambiente aceita: as suas e as padrão. A chave
  // estrangeira só confirma que a categoria existe algures.
  const categorias = new Map<string, Set<string>>();
  const semLugar: string[] = [];
  try {
    for (const [spaceId, spaceRows] of grouped) {
      const existentes = await repo.listExpenseUids(spaceId);
      const vistos = new Set(existentes.map((e) => e.uid));
      const novas = spaceRows.filter((r) => {
        if (vistos.has(r.uid)) return false;
        vistos.add(r.uid);
        return true;
      });
      novasPorAmbiente.set(spaceId, novas);
      // O limite é do ambiente de destino e só conta o que é mesmo novo. A lista
      // acima traz todas as despesas não eliminadas, que são as que o ocupam: se
      // ela não se conseguir ler, não se grava, e o limite também falha fechado.
      const { name, plan } = byId.get(spaceId)!.space;
      const cheio = recusaPorLimite({
        kind: "expenses",
        current: existentes.length,
        novos: novas.length,
        plan: plan ?? "free",
        onde: name,
      });
      if (cheio) semLugar.push(cheio);
      if (novas.some((r) => r.categoryId)) {
        categorias.set(spaceId, new Set((await repo.listCategories(spaceId)).map((c) => c.id)));
      }
    }
  } catch {
    return { ...resultado, falhou: true };
  }
  if (semLugar.length > 0) {
    throw new ImportError(
      `${semLugar.join(" ")} Não foi importado nada: desliga algumas linhas ou escolhe outro ambiente.`,
    );
  }

  // O utilizador confirmou que os dados saíram certos: guardamos a estrutura
  // para o próximo ficheiro deste banco ser reconhecido logo, por qualquer
  // pessoa. Só nomes de colunas e índices, nunca valores nem montantes.
  const tpl = payload.saveTemplate;
  if (tpl?.fingerprint && tpl.label.trim()) {
    await repo
      .saveImportTemplate({
        fingerprint: tpl.fingerprint,
        label: tpl.label.trim().slice(0, 60),
        header: tpl.header,
        mapping: tpl.mapping,
        createdBy: userId,
      })
      .catch(() => {
        // Guardar o template é um extra: nunca deve impedir a importação.
      });
  }

  for (const [spaceId, novas] of novasPorAmbiente) {
    const repetidas = grouped.get(spaceId)!.length - novas.length;
    resultado.repetidas += repetidas;
    resultado.faltam -= repetidas;
  }

  for (const [spaceId, novas] of novasPorAmbiente) {
    // Tudo repetido: não há lote a criar, que ficaria vazio no histórico.
    if (novas.length === 0) continue;
    const target = byId.get(spaceId)!;
    const isDefault = spaceId === defaultTarget.space.id;

    const payerId = isDefault
      ? payload.payerId
      : (target.fullMembers.find((m) => m.linkedUserId && m.linkedUserId === payerUserId)?.id ??
        target.viewerMemberId);

    // A divisão em percentagem é definida para participantes concretos, por isso
    // não se transfere entre ambientes: fora do ambiente por omissão, é igual.
    const split: Split = isDefault ? defaultSplit : { type: "EQUAL" };

    let entraram = 0;
    let repetidas = grouped.get(spaceId)!.length - novas.length;
    // Data da transação mais recente que entrou: é daqui que sai o "importar
    // desde" da próxima vez, sem ter de varrer o histórico todo.
    let lastTransactionDate: string | null = null;

    /**
     * Uma categoria que não serve cai, e a despesa entra sem ela. Recusar
     * prendia o ficheiro: quem apagasse a categoria a meio ficava a repetir uma
     * importação que nunca mais passava.
     */
    const categoriaDe = (row: ImportCommitRow) =>
      row.categoryId && categorias.get(spaceId)?.has(row.categoryId) ? row.categoryId : null;

    const contagens = () => ({
      importedCount: entraram,
      duplicateCount: Math.min(
        payload.duplicateCount + repetidas,
        Math.max(0, payload.rowCount - entraram),
      ),
      lastTransactionDate,
    });

    // O lote permite anular a importação. Se a tabela ainda não existir
    // (migração por aplicar), importamos na mesma: o dedup por UID continua a
    // proteger contra duplicados; só se perde o "anular lote".
    //
    // Nasce a zero e é acertado a cada bloco: se o servidor for interrompido a
    // meio, o lote diz o que entrou e não o que se queria que entrasse.
    let batchId: string | null = null;
    try {
      const batch = await repo.createImportBatch({
        spaceId,
        source: payload.source,
        fileName: payload.fileName,
        rowCount: payload.rowCount,
        ...contagens(),
        createdBy: userId,
      });
      batchId = batch.id;
    } catch {
      batchId = null;
    }

    // Da mais antiga para a mais recente, sem partir um dia: se parar a meio,
    // tudo até à última data que entrou está cá, e o "importar desde" continua
    // a ser verdade.
    const porData = [...novas].sort((a, b) =>
      a.transactionDate < b.transactionDate ? -1 : a.transactionDate > b.transactionDate ? 1 : 0,
    );

    for (const bloco of emBlocos(porData, LINHAS_POR_BLOCO, (r) => r.transactionDate)) {
      try {
        const { criadas, repetidas: jaLa } = await repo.createExpenses(
          spaceId,
          bloco.map((row) => {
            const kind = row.kind === "personal" ? "personal" : "shared";
            return {
              description: row.description,
              amountCents: row.amountCents,
              currency: "EUR",
              transactionDate: row.transactionDate,
              categoryId: categoriaDe(row),
              payerId,
              kind,
              split: kind === "personal" ? { type: "EQUAL" } : split,
              origin: "import",
              status: "confirmed",
              ownerId: kind === "personal" ? target.viewerMemberId : payerId,
              visibleToPartner: false,
              createdBy: userId,
              // UID do extrato: garante que reimportar o ficheiro não duplica.
              uid: row.uid,
              importBatchId: batchId,
            };
          }),
        );
        entraram += criadas.length;
        repetidas += jaLa;
        resultado.imported += criadas.length;
        resultado.repetidas += jaLa;
        resultado.faltam -= bloco.length;
        const entrou = new Set(criadas);
        for (const row of bloco) {
          if (!entrou.has(row.uid)) continue;
          lastTransactionDate = row.transactionDate;
          if (row.categoryId && !categoriaDe(row)) resultado.semCategoria += 1;
        }
      } catch (e) {
        resultado.falhou = true;
        if (e instanceof EscritaIncertaError) {
          resultado.porConfirmar = bloco.length;
          resultado.faltam -= bloco.length;
        }
        break;
      }
      if (batchId) {
        // Falhar aqui não desfaz o bloco, que já entrou: o seguinte volta a tentar.
        await repo.updateImportBatch(batchId, spaceId, contagens()).catch(() => {});
      }
    }

    if (entraram > 0) {
      resultado.perSpace.push({ spaceName: target.space.name, count: entraram });
    } else if (batchId && resultado.porConfirmar === 0) {
      // Não entrou nada: um lote vazio só fazia ruído, e passava por ser a
      // importação mais recente deste banco nos lembretes.
      await repo.undoImportBatch(batchId, spaceId, userId).catch(() => {});
    }
    if (resultado.falhou) break;
  }

  return resultado;
}

/** O resultado da importação, dito a quem importou. */
export function descreverImportacao(r: ImportResult): string {
  const detalhe = r.perSpace.map((s) => `${s.count} em ${s.spaceName}`).join(" · ");
  const jaLa =
    r.repetidas === 0
      ? ""
      : r.repetidas === 1
        ? " 1 já estava registada e não entrou outra vez."
        : ` ${r.repetidas} já estavam registadas e não entraram outra vez.`;

  const semCategoria =
    r.semCategoria === 0
      ? ""
      : r.semCategoria === 1
        ? " 1 ficou sem categoria, porque a escolhida não existe nesse ambiente."
        : ` ${r.semCategoria} ficaram sem categoria, porque a escolhida não existe nesse ambiente.`;

  if (!r.falhou) {
    if (r.imported === 0) return `Nada de novo para importar.${jaLa}`;
    return `${quantos(r.imported, "despesa importada", "despesas importadas")}: ${detalhe}.${jaLa}${semCategoria}`;
  }

  const partes = [
    r.imported === 0
      ? r.porConfirmar > 0
        ? "A importação falhou."
        : "A importação falhou e não entrou nenhuma despesa."
      : `A importação parou a meio. ${r.imported === 1 ? "Entrou 1 despesa" : `Entraram ${r.imported} despesas`} (${detalhe}).`,
  ];
  if (r.porConfirmar > 0) {
    partes.push(
      `Não consegui confirmar se ${r.porConfirmar === 1 ? "mais 1 entrou" : `mais ${r.porConfirmar} entraram`}.`,
    );
  }
  if (r.faltam > 0) partes.push(r.faltam === 1 ? "Falta 1." : `Faltam ${r.faltam}.`);
  return `${partes.join(" ")}${jaLa}${semCategoria} Podes importar outra vez, aqui ou com o mesmo ficheiro: só entra o que falta e nada fica repetido.`;
}

function buildImportSplit(payload: ImportCommitPayload, memberIds: string[]): Split {
  if (payload.splitType === "SOLE") {
    const target = payload.soleMemberId;
    if (!target || !memberIds.includes(target)) {
      throw new ImportError("Escolhe de quem é a despesa.");
    }
    const weights: Record<string, number> = {};
    for (const id of memberIds) weights[id] = id === target ? 100 : 0;
    return { type: "PERCENT", weights };
  }

  if (payload.splitType === "PERCENT" && memberIds.length === 2) {
    const pa = payload.percentA ?? 50;
    if (pa < 0 || pa > 100) throw new ImportError("Percentagem inválida.");
    return { type: "PERCENT", weights: { [memberIds[0]!]: pa, [memberIds[1]!]: 100 - pa } };
  }

  return { type: "EQUAL" };
}
