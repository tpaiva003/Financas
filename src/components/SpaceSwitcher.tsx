"use client";

import { useState } from "react";
import Link from "next/link";
import { setCurrentSpaceAction } from "@/app/(app)/actions/ambientes";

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
  const [open, setOpen] = useState(false);

  return (
    <div className="relative min-w-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex min-w-0 items-center gap-1.5 rounded-full border border-hair px-3 py-1.5 text-sm text-fg transition hover:border-fg/30"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <span className="max-w-[9rem] truncate">{currentName}</span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {open ? (
        <>
          <button
            type="button"
            aria-hidden
            tabIndex={-1}
            className="fixed inset-0 z-30 cursor-default"
            onClick={() => setOpen(false)}
          />
          <div role="menu" className="menu absolute left-0 z-40 mt-2 w-60">
            <p className="eyebrow px-3 pb-1.5 pt-2">Ambientes</p>
            {spaces.map((s) => (
              <form action={setCurrentSpaceAction} key={s.id}>
                <input type="hidden" name="spaceId" value={s.id} />
                <button
                  type="submit"
                  className={`menu-item ${s.id === currentId ? "text-fg" : ""}`}
                >
                  <span className="truncate">{s.name}</span>
                  {s.id === currentId ? <span className="text-credit">✓</span> : null}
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
        </>
      ) : null}
    </div>
  );
}
