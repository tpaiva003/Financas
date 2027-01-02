"use client";

import { useEffect, useMemo, useState } from "react";
import { useFormState } from "react-dom";
import { commitImportAction } from "@/app/(app)/actions/importacao";
import type { ActionState } from "@/app/(app)/actions/_tipos";
import { formatCents } from "@/lib/domain";
import { findSimilar } from "@/lib/import/similar";
import type { ImportCommitPayload, ImportPreview, ImportPreviewRow } from "@/lib/import/types";
import { quantos } from "@/lib/texto";
import { Modal } from "../Modal";
import { ComoSeCalcula } from "../ui/ComoSeCalcula";
import { BarraDeGuardar, semEnter } from "./BarraDeGuardar";
import { Escolha } from "./Escolha";
import { LinhaDaRevisao, type RowState } from "./LinhaDaRevisao";
import { dataPt } from "./revisao";

/** Dia seguinte a uma data ISO (aaaa-mm-dd). */
function nextDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

const vazio: ActionState = {};

/** O último passo: o que vai entrar, linha a linha, e o botão que o guarda. */
export function RevisaoDoExtrato({
  preview,
  podeEnsinar,
  aoGuardar,
}: {
  preview: ImportPreview;
  /** O formato era novo: vale a pena propor guardá-lo para todos. */
  podeEnsinar: boolean;
  aoGuardar: (mensagem: string) => void;
}) {
  // Aqui e não no pai: um ficheiro novo começa sem o resultado do anterior.
  const [state, action] = useFormState(commitImportAction, vazio);
  useEffect(() => {
    if (state.ok) aoGuardar(state.message ?? "Importado.");
  }, [state, aoGuardar]);

  const spaceById = useMemo(
    () => new Map(preview.spaces.map((s) => [s.id, s])),
    [preview.spaces],
  );
  const defaultSpace = spaceById.get(preview.defaultSpaceId) ?? preview.spaces[0]!;
  const members = defaultSpace.members;

  /** Estado de uma linha face ao ambiente que tem escolhido nesse momento. */
  const rowFacts = (r: ImportPreviewRow, spaceId: string) => {
    const space = spaceById.get(spaceId) ?? defaultSpace;
    const isDuplicate = space.duplicateUids.includes(r.uid);
    const inCoveredPeriod =
      space.lastExpenseDate !== null && r.transactionDate <= space.lastExpenseDate;
    return { space, isDuplicate, inCoveredPeriod };
  };

  // Só entra o que é seguro por omissão: nada de duplicados, nada de períodos já
  // registados na app e nada que pareça uma despesa manual já existente.
  const isEligible = (r: ImportPreviewRow, spaceId: string, from: string) => {
    const { isDuplicate, inCoveredPeriod } = rowFacts(r, spaceId);
    if (isDuplicate || r.repeatedInFile || r.reconcileHint) return false;
    if (from ? r.transactionDate < from : inCoveredPeriod) return false;
    return true;
  };

  const descriptions = useMemo(() => preview.rows.map((r) => r.description), [preview.rows]);

  const suggestedFrom = defaultSpace.lastExpenseDate
    ? nextDay(defaultSpace.lastExpenseDate)
    : "";
  const [fromDate, setFromDate] = useState(suggestedFrom);

  const [rows, setRows] = useState<RowState[]>(() =>
    preview.rows.map((r) => ({
      include: isEligible(r, preview.defaultSpaceId, suggestedFrom),
      categoryId: r.suggestedCategoryId ?? "",
      kind: "shared" as const,
      spaceId: preview.defaultSpaceId,
    })),
  );

  /** Muda a data de corte e volta a aplicar a seleção segura. */
  const applyFromDate = (value: string) => {
    setFromDate(value);
    setRows((prev) =>
      prev.map((r, i) => ({ ...r, include: isEligible(preview.rows[i]!, r.spaceId, value) })),
    );
  };
  const [payerId, setPayerId] = useState(
    defaultSpace.members.some((m) => m.id === defaultSpace.viewerMemberId)
      ? defaultSpace.viewerMemberId
      : (defaultSpace.members[0]?.id ?? ""),
  );
  const [splitType, setSplitType] = useState<"EQUAL" | "PERCENT" | "SOLE">("EQUAL");
  const [percentA, setPercentA] = useState(50);
  const [soleId, setSoleId] = useState(members[0]?.id ?? "");
  const [bulkCategory, setBulkCategory] = useState("");
  const [bulkSpace, setBulkSpace] = useState(preview.defaultSpaceId);

  // Guardar o formato: só faz sentido se foi o utilizador a indicar as colunas
  // e ainda não conhecíamos esta estrutura.
  const canSaveTemplate =
    podeEnsinar && preview.manualMapping && Boolean(preview.fingerprint && preview.mapping);
  const [saveTemplate, setSaveTemplate] = useState(true);
  const [templateLabel, setTemplateLabel] = useState("");

  const isPair = members.length === 2;
  const selected = rows.filter((r) => r.include).length;
  const total = useMemo(
    () => preview.rows.reduce((sum, r, i) => (rows[i]?.include ? sum + r.amountCents : sum), 0),
    [preview.rows, rows],
  );

  const setRow = (i: number, patch: Partial<RowState>) =>
    setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));

  /**
   * Ao classificar uma linha, propõe aplicar a mesma categoria às despesas do
   * mesmo comerciante que ainda não a têm. Fica uma proposta, nunca automático.
   */
  const [similarPrompt, setSimilarPrompt] = useState<{
    index: number;
    categoryId: string;
    targets: number[];
  } | null>(null);

  const setRowCategory = (i: number, categoryId: string) => {
    setRow(i, { categoryId });
    if (!categoryId) {
      setSimilarPrompt(null);
      return;
    }
    const spaceId = rows[i]!.spaceId;
    const targets = findSimilar(descriptions, i).filter(
      (idx) => idx !== i && rows[idx]!.spaceId === spaceId && rows[idx]!.categoryId !== categoryId,
    );
    setSimilarPrompt(targets.length > 0 ? { index: i, categoryId, targets } : null);
  };

  const applySimilar = () => {
    if (!similarPrompt) return;
    const { categoryId, targets } = similarPrompt;
    setRows((prev) => prev.map((r, idx) => (targets.includes(idx) ? { ...r, categoryId } : r)));
    setSimilarPrompt(null);
  };

  /**
   * Mudar de ambiente muda o que é duplicado e o que já está coberto, e as
   * categorias são de outro ambiente: por isso a categoria é reposta.
   */
  const setRowSpace = (i: number, spaceId: string) =>
    setRows((prev) =>
      prev.map((r, idx) => {
        if (idx !== i) return r;
        const { isDuplicate } = rowFacts(preview.rows[i]!, spaceId);
        return { ...r, spaceId, categoryId: "", include: isDuplicate ? false : r.include };
      }),
    );

  // "Selecionar todas" nunca liga duplicados: essa é uma garantia do produto.
  const setAllIncluded = (include: boolean) =>
    setRows((prev) =>
      prev.map((r, i) =>
        rowFacts(preview.rows[i]!, r.spaceId).isDuplicate ? r : { ...r, include },
      ),
    );

  const applyBulkCategory = () => {
    if (!bulkCategory) return;
    setRows((prev) => prev.map((r) => (r.include ? { ...r, categoryId: bulkCategory } : r)));
  };

  /** Envia as selecionadas para outro ambiente de uma vez. */
  const applyBulkSpace = () =>
    setRows((prev) =>
      prev.map((r) => (r.include ? { ...r, spaceId: bulkSpace, categoryId: "" } : r)),
    );

  /** Marca todas as selecionadas como pessoais ou partilhadas. */
  const applyBulkKind = (kind: "shared" | "personal") =>
    setRows((prev) => prev.map((r) => (r.include ? { ...r, kind } : r)));

  /**
   * Atalho para o caso comum: as contas partilhadas desse período já estão
   * acertadas, mas falta o histórico pessoal. Liga as linhas do período já
   * coberto e marca-as como pessoais, para não mexer no saldo com ninguém.
   */
  const includeCoveredAsPersonal = () =>
    setRows((prev) =>
      prev.map((r, i) => {
        const { isDuplicate, inCoveredPeriod } = rowFacts(preview.rows[i]!, r.spaceId);
        if (isDuplicate || !inCoveredPeriod) return r;
        return { ...r, include: true, kind: "personal" as const };
      }),
    );

  // Contagens vivas, sempre face ao ambiente atual de cada linha.
  const duplicateCount = preview.rows.reduce(
    (n, r, i) => (rowFacts(r, rows[i]!.spaceId).isDuplicate ? n + 1 : n),
    0,
  );
  const coveredCount = preview.rows.reduce(
    (n, r, i) => (rowFacts(r, rows[i]!.spaceId).inCoveredPeriod ? n + 1 : n),
    0,
  );
  const overlapping = preview.rows.reduce(
    (n, r, i) => (rows[i]!.include && rowFacts(r, rows[i]!.spaceId).inCoveredPeriod ? n + 1 : n),
    0,
  );
  const overlappingShared = preview.rows.reduce(
    (n, r, i) =>
      rows[i]!.include &&
      rows[i]!.kind === "shared" &&
      rowFacts(r, rows[i]!.spaceId).inCoveredPeriod
        ? n + 1
        : n,
    0,
  );
  const personalCount = rows.filter((r) => r.include && r.kind === "personal").length;
  // Resumo por ambiente das linhas que vão mesmo entrar.
  const perSpaceCounts = preview.spaces
    .map((s) => ({ name: s.name, count: rows.filter((r) => r.include && r.spaceId === s.id).length }))
    .filter((s) => s.count > 0);

  const payload: ImportCommitPayload = {
    defaultSpaceId: preview.defaultSpaceId,
    source: preview.source,
    fileName: preview.fileName,
    rowCount: preview.rowCount,
    duplicateCount,
    payerId,
    splitType,
    percentA,
    soleMemberId: soleId,
    rows: preview.rows
      .map((r, i) => ({ r, s: rows[i]! }))
      .filter(({ s }) => s.include)
      .map(({ r, s }) => ({
        uid: r.uid,
        description: r.description,
        transactionDate: r.transactionDate,
        amountCents: r.amountCents,
        categoryId: s.categoryId || null,
        kind: s.kind,
        spaceId: s.spaceId,
      })),
    saveTemplate:
      canSaveTemplate && saveTemplate && templateLabel.trim()
        ? {
            fingerprint: preview.fingerprint!,
            label: templateLabel.trim(),
            header: preview.header,
            mapping: preview.mapping!,
          }
        : null,
  };

  const [emMassa, setEmMassa] = useState(false);
  /** Aplica às escolhidas e fecha, para se ver o resultado na lista. */
  const aplicar = (fazer: () => void) => {
    fazer();
    setEmMassa(false);
  };

  const semCategoria = rows.filter((r) => r.include && !r.categoryId).length;
  const indices = preview.rows.map((_, i) => i);
  const existe = (i: number) => rowFacts(preview.rows[i]!, rows[i]!.spaceId).isDuplicate;
  const jaExistem = indices.filter(existe);
  const porRever = indices.filter((i) => !existe(i));

  const linha = (i: number) => {
    const r = preview.rows[i]!;
    const facts = rowFacts(r, rows[i]!.spaceId);
    return (
      <LinhaDaRevisao
        key={`${r.uid}-${i}`}
        row={r}
        state={rows[i]!}
        spaces={preview.spaces}
        destino={facts.space}
        noHabitual={rows[i]!.spaceId === preview.defaultSpaceId}
        isDuplicate={facts.isDuplicate}
        inCoveredPeriod={facts.inCoveredPeriod}
        onChange={(patch) => setRow(i, patch)}
        onCategoryChange={(categoryId) => setRowCategory(i, categoryId)}
        onSpaceChange={(spaceId) => setRowSpace(i, spaceId)}
        parecidas={
          similarPrompt?.index === i
            ? {
                count: similarPrompt.targets.length,
                categoryName:
                  facts.space.categories.find((c) => c.id === similarPrompt.categoryId)?.name ??
                  "esta categoria",
                onApply: applySimilar,
                onDismiss: () => setSimilarPrompt(null),
              }
            : null
        }
      />
    );
  };

  return (
    <form action={action} onKeyDown={semEnter} className="space-y-5">
      <input type="hidden" name="payload" value={JSON.stringify(payload)} />

      <div>
        <h2 className="font-display text-xl font-semibold tracking-tight text-fg">
          {selected === 0
            ? "Nada escolhido para entrar"
            : `${selected === 1 ? "Vai entrar" : "Vão entrar"} ${quantos(selected, "despesa")}`}
        </h2>
        <p className="mt-1 text-sm text-fg-muted">
          {quantos(preview.rowCount, "linha lida", "linhas lidas")}
          {duplicateCount > 0
            ? `, ${duplicateCount === 1 ? "1 já existia e fica" : `${duplicateCount} já existiam e ficam`} de fora`
            : ""}
          {semCategoria > 0 ? `. ${semCategoria} sem categoria` : ""}.
          {perSpaceCounts.length > 1
            ? ` Destino: ${perSpaceCounts.map((s) => `${s.count} em ${s.name}`).join(", ")}.`
            : ""}
        </p>
      </div>

      {/* Aviso em tempo real: estás mesmo a acrescentar a um período já coberto. */}
      {overlapping > 0 ? (
        <div
          role="status"
          className={`rounded-inner border px-4 py-3 text-sm ${
            overlappingShared > 0 ? "border-warn/40 bg-warn/10 text-fg" : "border-hair text-fg-muted"
          }`}
        >
          <p className="font-medium">
            {overlapping === 1 ? "1 despesa cai" : `${overlapping} despesas caem`} num período que já tens registado.
          </p>
          <p className="mt-1 text-fg-muted">
            {overlappingShared > 0
              ? `${
                  overlappingShared === 1 ? "1 está como partilhada e vai" : `${overlappingShared} estão como partilhadas e vão`
                } alterar o saldo desse período, que podes já ter acertado. Se é só para o teu histórico, marca como “Só minha”.`
              : "Estão todas como “Só minha”: contam para a tua análise e não mexem no saldo."}
          </p>
        </div>
      ) : null}

      {/* O que se aplica a todas as despesas importadas */}
      <section aria-label="Para todas as despesas" className="card grid gap-5 p-4 sm:p-5 lg:grid-cols-3 lg:gap-7">
        {members.length > 1 ? (
          <>
            <div role="group" aria-label="Quem pagou">
              <span className="label">Quem pagou</span>
              <div className="grid grid-cols-2 gap-2">
                {members.map((m) => (
                  <Escolha key={m.id} ativa={payerId === m.id} aoEscolher={() => setPayerId(m.id)}>
                    {m.name}
                  </Escolha>
                ))}
              </div>
            </div>

            <div role="group" aria-label="Como se dividem as partilhadas">
              <span className="label">Como se dividem as partilhadas</span>
              <div className={`grid gap-2 ${isPair ? "grid-cols-3" : "grid-cols-2"}`}>
                <Escolha ativa={splitType === "EQUAL"} aoEscolher={() => setSplitType("EQUAL")}>
                  {isPair ? "50 / 50" : "Iguais"}
                </Escolha>
                {isPair ? (
                  <Escolha ativa={splitType === "PERCENT"} aoEscolher={() => setSplitType("PERCENT")}>
                    Outra %
                  </Escolha>
                ) : null}
                <Escolha ativa={splitType === "SOLE"} aoEscolher={() => setSplitType("SOLE")}>Só de…</Escolha>
              </div>

              {splitType === "PERCENT" && isPair ? (
                <div className="mt-3">
                  <div className="flex items-center justify-between gap-3 text-[0.8125rem] text-fg-muted">
                    <span>{members[0]!.name}: <span className="font-mono text-fg">{percentA}%</span></span>
                    <span>{members[1]!.name}: <span className="font-mono text-fg">{100 - percentA}%</span></span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={percentA}
                    onChange={(e) => setPercentA(Number(e.target.value))}
                    className="h-10 w-full accent-marca"
                    aria-label={`Percentagem de ${members[0]!.name}`}
                  />
                </div>
              ) : null}

              {splitType === "SOLE" ? (
                <div role="group" aria-label="De quem são" className="mt-2 grid grid-cols-2 gap-2">
                  {members.map((m) => (
                    <Escolha key={m.id} ativa={soleId === m.id} aoEscolher={() => setSoleId(m.id)}>
                      {m.name}
                    </Escolha>
                  ))}
                </div>
              ) : null}
            </div>
          </>
        ) : null}

        {/* Proteção contra sobreposição com o que já está registado. */}
        <div>
          <label className="label" htmlFor="from-date">Só a partir de</label>
          <div className="flex items-center gap-1">
            <input
              id="from-date"
              type="date"
              value={fromDate}
              onChange={(e) => applyFromDate(e.target.value)}
              className="input min-h-[2.75rem] min-w-0"
            />
            {fromDate ? (
              <button type="button" onClick={() => applyFromDate("")} className="btn-ghost shrink-0 px-3">
                Limpar
              </button>
            ) : null}
          </div>
          {defaultSpace.lastExpenseDate ? (
            <p className="mt-1.5 text-[0.8125rem] leading-snug text-fg-muted">
              A última despesa em {defaultSpace.name} é de {dataPt(defaultSpace.lastExpenseDate)}.
              {coveredCount > 0
                ? ` ${coveredCount === 1 ? "1 linha é" : `${coveredCount} linhas são`} desse dia ou de antes.`
                : ""}
            </p>
          ) : null}
        </div>

        {/* Atalho: recuperar o histórico pessoal de um período já acertado. */}
        {coveredCount > 0 ? (
          <ComoSeCalcula titulo="Falta-te o histórico de um período já acertado?" className="lg:col-span-3">
            <p>
              As linhas desse período vêm desligadas, para não repetir o que já lá está.
              Podes ligá-las uma a uma, ou todas de uma vez como só tuas: contam para a
              tua análise e não mexem no saldo com ninguém.
            </p>
            <button type="button" onClick={includeCoveredAsPersonal} className="btn-secondary">
              Incluir esse período como só meu
            </button>
          </ComoSeCalcula>
        ) : null}
      </section>

      <section aria-label="Linhas do extrato">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <div className="-ml-3 flex">
            <button type="button" onClick={() => setAllIncluded(true)} className="btn-ghost min-h-[2.5rem] px-3">
              Escolher todas
            </button>
            <button type="button" onClick={() => setAllIncluded(false)} className="btn-ghost min-h-[2.5rem] px-3">
              Nenhuma
            </button>
          </div>
          <button
            type="button"
            disabled={selected === 0}
            onClick={() => setEmMassa(true)}
            className="btn-secondary min-h-[2.5rem] px-4 py-2"
          >
            Alterar as escolhidas
          </button>
        </div>

        {porRever.length > 0 ? (
          <ul className="card divide-y divide-hair2">{porRever.map(linha)}</ul>
        ) : (
          <p className="card px-5 py-6 text-center text-sm text-fg-muted">
            Já está tudo registado: este extrato não traz nada de novo.
          </p>
        )}

        {jaExistem.length > 0 ? (
          <ComoSeCalcula titulo={`Ver ${jaExistem.length === 1 ? "a que já existia" : `as ${jaExistem.length} que já existiam`}`} className="mt-3 [&>div]:max-w-none">
            <ul className="card divide-y divide-hair2">{jaExistem.map(linha)}</ul>
          </ComoSeCalcula>
        ) : null}
      </section>

      {/* Aprender este banco: guarda-se o formato, nunca os movimentos. */}
      {canSaveTemplate ? (
        <section className="card p-4 sm:p-5">
          <label className="flex min-h-[2.5rem] items-center gap-2.5 text-sm font-medium text-fg">
            <input
              type="checkbox"
              checked={saveTemplate}
              onChange={(e) => setSaveTemplate(e.target.checked)}
              className="h-5 w-5 shrink-0 accent-marca"
            />
            Guardar este formato para a próxima
          </label>
          <p className="mt-1 text-[0.8125rem] text-fg-muted">
            Ficam guardados só os nomes das colunas, para ti e para quem importar o
            mesmo banco. Confirma primeiro que as datas e os valores estão certos.
          </p>
          {saveTemplate ? (
            <div className="mt-3 max-w-sm">
              <label className="label" htmlFor="tpl-label">Nome deste formato</label>
              <input
                id="tpl-label"
                value={templateLabel}
                onChange={(e) => setTemplateLabel(e.target.value)}
                placeholder="ex.: Millennium bcp (conta)"
                className="input"
                maxLength={60}
              />
              {!templateLabel.trim() ? (
                <p className="mt-1 text-xs text-fg-muted">
                  Sem nome, as despesas entram na mesma e o formato não fica guardado.
                </p>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}

      <BarraDeGuardar
        desligado={selected === 0}
        erro={state.error}
        texto={selected === 0 ? "Nada a guardar" : `Guardar ${quantos(selected, "despesa")}`}
      >
        Total{" "}
        <span className="block font-mono text-[0.9375rem] text-fg tnum sm:inline">
          <span className="dinheiro">{formatCents(total)}</span>
        </span>
        {personalCount > 0 ? (
          <span className="hidden sm:inline">, {personalCount === 1 ? "1 só tua" : `${personalCount} só tuas`}</span>
        ) : null}
      </BarraDeGuardar>

      {emMassa ? (
        <Modal lateral titulo={`Alterar ${quantos(selected, "despesa")}`} aoFechar={() => setEmMassa(false)}>
          <div className="space-y-6">
            <div>
              <label className="label" htmlFor="bulk-cat">Categoria</label>
              <div className="flex gap-2">
                <select
                  id="bulk-cat"
                  value={bulkCategory}
                  onChange={(e) => setBulkCategory(e.target.value)}
                  className="select min-h-[2.75rem] min-w-0"
                >
                  <option value="">Escolher…</option>
                  {defaultSpace.categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.icon ? `${c.icon} ` : ""}{c.name}</option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!bulkCategory}
                  onClick={() => aplicar(applyBulkCategory)}
                  className="btn-secondary shrink-0"
                >
                  Aplicar
                </button>
              </div>
            </div>
            <div role="group" aria-label="Divisão">
              <span className="label">Divisão</span>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => aplicar(() => applyBulkKind("shared"))} className="btn-secondary">
                  Partilhadas
                </button>
                <button type="button" onClick={() => aplicar(() => applyBulkKind("personal"))} className="btn-secondary">
                  Só minhas
                </button>
              </div>
            </div>
            {preview.spaces.length > 1 ? (
              <div>
                <label className="label" htmlFor="bulk-space">Enviar para outro ambiente</label>
                <div className="flex gap-2">
                  <select
                    id="bulk-space"
                    value={bulkSpace}
                    onChange={(e) => setBulkSpace(e.target.value)}
                    className="select min-h-[2.75rem] min-w-0"
                  >
                    {preview.spaces.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                  <button type="button" onClick={() => aplicar(applyBulkSpace)} className="btn-secondary shrink-0">
                    Enviar
                  </button>
                </div>
                <p className="mt-1.5 text-[0.8125rem] text-fg-muted">
                  As categorias são de cada ambiente: nas que mudarem, escolhe-as outra vez.
                </p>
              </div>
            ) : null}
          </div>
        </Modal>
      ) : null}
    </form>
  );
}
