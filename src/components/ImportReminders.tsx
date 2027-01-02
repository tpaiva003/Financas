import {
  saveImportReminderAction,
  deleteImportReminderAction,
} from "@/app/(app)/actions/importacao";
import { FREQUENCY_LABELS, type ReminderState } from "@/lib/domain";
import { IMPORT_SOURCES } from "@/lib/import/types";
import type { SpaceReminders } from "@/lib/services/reminder-service";
import { quantos } from "@/lib/texto";
import { Folha } from "@/components/ui/Folha";
import { ConfirmarAcao } from "./importar/ConfirmarAcao";
import { dataPt } from "./importar/revisao";

const STATE_STYLE: Record<ReminderState, string> = {
  overdue: "border-warn/40 text-warn",
  due: "border-marca/40 text-marca-tinta",
  never: "",
  ok: "",
};

const STATE_LABEL: Record<ReminderState, string> = {
  overdue: "Atrasado",
  due: "Está na hora",
  never: "Por importar",
  ok: "Em dia",
};

function Periodicidade({ id, valor = "monthly" }: { id: string; valor?: string }) {
  return (
    <div>
      <label className="label" htmlFor={id}>De quanto em quanto tempo</label>
      <select id={id} name="frequency" defaultValue={valor} className="select min-h-[2.75rem]">
        {Object.entries(FREQUENCY_LABELS).map(([freq, label]) => (
          <option key={freq} value={freq}>{label}</option>
        ))}
      </select>
    </div>
  );
}

/**
 * Lembretes de importação por banco (REQ-IMP-8).
 *
 * Mostra, para cada banco, quando foi a última importação, se já está na hora
 * da próxima e, o mais útil, a partir de que data se deve importar, para não
 * sobrepor o que já está registado.
 */
export function ImportReminders({ spaces }: { spaces: SpaceReminders[] }) {
  const comAlgo = spaces.filter((s) => s.reminders.length > 0 || s.unconfigured.length > 0);
  const variosAmbientes = spaces.length > 1;

  return (
    <section className="card p-4 sm:p-5">
      <h2 className="font-display text-lg font-semibold tracking-tight text-fg">Lembretes</h2>
      {comAlgo.length === 0 ? (
        <p className="mt-1 text-sm text-fg-muted">
          A app avisa quando é altura de importar outra vez, e a partir de que dia.
        </p>
      ) : null}

      {comAlgo.map((space) => (
        <div key={space.spaceId} className="mt-2">
          {variosAmbientes ? <h3 className="eyebrow">{space.spaceName}</h3> : null}
          <ul className="divide-y divide-hair2">
            {space.reminders.map((r) => {
              const nome = r.label || r.source;
              const campos = { spaceId: space.spaceId, source: r.source };
              return (
                <li key={r.source} className="flex items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-fg">
                      {nome}
                      <span className={`chip font-normal ${STATE_STYLE[r.state]}`}>
                        {STATE_LABEL[r.state]}
                        {r.state === "overdue" ? ` há ${quantos(r.overdueDays, "dia")}` : ""}
                      </span>
                    </p>
                    {r.fromDate ? (
                      <p className="mt-0.5 text-[0.8125rem] text-fg">
                        Importa a partir de {dataPt(r.fromDate)}
                      </p>
                    ) : null}
                    <p className="mt-0.5 text-[0.8125rem] leading-snug text-fg-muted">
                      {FREQUENCY_LABELS[r.frequency]}
                      {r.lastImportAt ? ` · última a ${dataPt(r.lastImportAt)}` : ""}
                      {r.nextDueDate ? ` · próxima a ${dataPt(r.nextDueDate)}` : ""}
                    </p>
                  </div>
                  <Folha
                    botao="Alterar"
                    rotulo={`Alterar o lembrete de ${nome}`}
                    titulo={`Lembrete de ${nome}`}
                    classeDoBotao="btn-ghost min-h-[2.5rem] shrink-0 px-3 text-[0.8125rem]"
                    fecharAoEnviar
                  >
                    <form action={saveImportReminderAction} className="space-y-4">
                      <input type="hidden" name="spaceId" value={space.spaceId} />
                      <input type="hidden" name="source" value={r.source} />
                      <input type="hidden" name="label" value={r.label ?? ""} />
                      <Periodicidade id={`freq-${space.spaceId}-${r.source}`} valor={r.frequency} />
                      <button type="submit" className="btn-primary">Guardar</button>
                    </form>
                    <div className="-ml-3 mt-4">
                      <ConfirmarAcao
                        botao="Remover lembrete"
                        rotulo={`Remover o lembrete de ${nome}`}
                        titulo="Remover este lembrete?"
                        confirmar="Remover"
                        acao={deleteImportReminderAction}
                        campos={campos}
                      >
                        <p>Deixas de receber este aviso. As despesas já importadas ficam como estão.</p>
                      </ConfirmarAcao>
                    </div>
                  </Folha>
                </li>
              );
            })}

            {/* Bancos já importados que ainda não têm periodicidade definida. */}
            {space.unconfigured.map((u) => (
              <li key={u.source} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-fg">{u.label}</p>
                  <p className="mt-0.5 text-[0.8125rem] text-fg-muted">
                    Última importação a {dataPt(u.lastImportAt)}, sem lembrete
                  </p>
                </div>
                <Folha
                  botao="Lembrar-me"
                  rotulo={`Lembrar-me de importar ${u.label}`}
                  titulo={`Lembrete de ${u.label}`}
                  classeDoBotao="btn-secondary min-h-[2.5rem] shrink-0 px-3.5 py-1.5 text-[0.8125rem]"
                  fecharAoEnviar
                >
                  <form action={saveImportReminderAction} className="space-y-4">
                    <input type="hidden" name="spaceId" value={space.spaceId} />
                    <input type="hidden" name="source" value={u.source} />
                    <Periodicidade id={`new-freq-${space.spaceId}-${u.source}`} />
                    <button type="submit" className="btn-primary">Criar lembrete</button>
                  </form>
                </Folha>
              </li>
            ))}
          </ul>
        </div>
      ))}

      {/* Criar um lembrete para um banco ainda não importado. */}
      <div className="mt-3">
        <Folha
          botao={comAlgo.length === 0 ? "Criar lembrete" : "Lembrete para outro banco"}
          titulo="Novo lembrete"
          classeDoBotao={comAlgo.length === 0 ? "btn-secondary" : "btn-ghost -ml-3 min-h-[2.5rem] px-3 text-[0.8125rem]"}
          fecharAoEnviar
        >
          <form action={saveImportReminderAction} className="space-y-4">
            <div>
              <label className="label" htmlFor="rem-source">Banco</label>
              <select id="rem-source" name="source" className="select min-h-[2.75rem]">
                {IMPORT_SOURCES.map((s) => (
                  <option key={s.id} value={s.id}>{s.label}</option>
                ))}
              </select>
            </div>
            <Periodicidade id="rem-freq" />
            <div>
              <label className="label" htmlFor="rem-space">Ambiente</label>
              <select id="rem-space" name="spaceId" className="select min-h-[2.75rem]">
                {spaces.map((s) => (
                  <option key={s.spaceId} value={s.spaceId}>{s.spaceName}</option>
                ))}
              </select>
            </div>
            <button type="submit" className="btn-primary">Criar lembrete</button>
          </form>
        </Folha>
      </div>
    </section>
  );
}
