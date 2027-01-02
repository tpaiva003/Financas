"use client";

import Link from "next/link";
import { setCurrentSpaceAction } from "@/app/(app)/actions/ambientes";
import { usePainelSuspenso } from "./usePainelSuspenso";

interface SpaceOpt {
  id: string;
  name: string;
}

export function SpaceSwitcher({
  spaces,
  currentId,
  currentName,
}: {
  spaces: SpaceOpt[];
  currentId: string;
  currentName: string;
}) {
  const { aberto: open, setAberto: setOpen, caixa, botao, aoPerderFoco } = usePainelSuspenso();

  return (
    <div ref={caixa} className="relative min-w-0 apertado:order-last apertado:w-full lg:w-full" onBlur={aoPerderFoco}>
      <button
        ref={botao}
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex min-w-0 max-w-full items-center gap-1.5 rounded-full border border-hair px-3 lg:w-full lg:justify-between lg:px-4 py-1.5 text-sm text-fg transition hover:border-fg/30"
        aria-expanded={open}
        aria-controls="menu-ambientes"
        aria-label={`Ambiente: ${currentName}`}
      >
        <span className="max-w-[9rem] truncate apertado:max-w-full lg:max-w-full">{currentName}</span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {open ? (
          <div id="menu-ambientes" className="menu absolute left-0 z-40 mt-2 w-[min(15rem,80vw)] lg:w-full">
            <p className="eyebrow px-3 pb-1.5 pt-2">Ambientes</p>
            {spaces.map((s) => (
              <form action={setCurrentSpaceAction} key={s.id}>
                <input type="hidden" name="spaceId" value={s.id} />
                <button
                  type="submit"
                  aria-current={s.id === currentId ? "true" : undefined}
                  className={`menu-item ${s.id === currentId ? "text-fg" : ""}`}
                >
                  <span className="truncate">{s.name}</span>
                  {s.id === currentId ? <span aria-hidden className="text-marca-tinta">✓</span> : null}
                </button>
              </form>
            ))}
            {/* O espaço é que separa os ambientes das ações, não um fio. */}
            <Link href="/ambiente" className="menu-item mt-1" onClick={() => setOpen(false)}>
              Gerir participantes
            </Link>
            <Link href="/ambientes/novo" className="menu-item" onClick={() => setOpen(false)}>
              + Novo ambiente
            </Link>
          </div>
      ) : null}
    </div>
  );
}
