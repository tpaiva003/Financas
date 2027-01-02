"use client";

import { moveSpaceAction } from "@/app/(app)/actions/ambientes";
import { Icone } from "./ui/Icones";

/**
 * Ordem dos ambientes. Setas em vez de arrastar: funciona bem no telemóvel e
 * é acessível por teclado.
 */
export function SpaceOrderManager({
  spaces,
  currentId,
}: {
  spaces: { id: string; name: string }[];
  currentId: string;
}) {
  if (spaces.length < 2) return null;

  return (
    <div>
      <p className="mb-3 text-sm text-fg-muted">É por esta ordem que aparecem quando trocas de ambiente.</p>
      <ol className="divide-y divide-hair2">
        {spaces.map((s, i) => (
          <li key={s.id} className="flex items-center justify-between gap-3 py-1.5">
            <span className="min-w-0 break-words text-sm text-fg">
              {s.name}
              {s.id === currentId ? <span className="ml-2 text-[0.8125rem] text-fg-muted">este</span> : null}
            </span>
            <span className="flex shrink-0 items-center">
              <MoveButton spaceId={s.id} dir="up" disabled={i === 0} rotulo={`Subir ${s.name}`} />
              <MoveButton
                spaceId={s.id}
                dir="down"
                disabled={i === spaces.length - 1}
                rotulo={`Descer ${s.name}`}
              />
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function MoveButton({
  spaceId,
  dir,
  disabled,
  rotulo,
}: {
  spaceId: string;
  dir: "up" | "down";
  disabled: boolean;
  rotulo: string;
}) {
  return (
    <form action={moveSpaceAction}>
      <input type="hidden" name="spaceId" value={spaceId} />
      <input type="hidden" name="dir" value={dir} />
      <button
        type="submit"
        disabled={disabled}
        aria-label={rotulo}
        className="grid h-11 w-11 place-items-center rounded-full text-fg-muted transition-colors hover:bg-panel2 hover:text-fg disabled:opacity-30"
      >
        <Icone nome="baixo" tamanho={18} className={dir === "up" ? "rotate-180" : undefined} />
      </button>
    </form>
  );
}
