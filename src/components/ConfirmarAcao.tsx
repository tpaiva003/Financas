"use client";

import { Modal } from "./Modal";

/** A pergunta antes de uma ação da lista que não tem volta. */
export function ConfirmarAcao({
  titulo,
  children,
  botao,
  perigo = false,
  aCorrer,
  falhou,
  aoConfirmar,
  aoFechar,
}: {
  titulo: string;
  children: React.ReactNode;
  botao: string;
  perigo?: boolean;
  aCorrer: boolean;
  falhou: boolean;
  aoConfirmar: () => void;
  aoFechar: () => void;
}) {
  return (
    <Modal titulo={titulo} aoFechar={aoFechar}>
      <div className="mt-2 space-y-2 text-sm leading-relaxed text-fg-muted">{children}</div>
      {falhou ? (
        <p role="alert" className="mt-3 text-sm text-debt">
          Não deu para confirmar que ficou feito. Vê se mudou na lista e tenta outra vez.
        </p>
      ) : null}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={aoFechar} className="btn-ghost">
          Cancelar
        </button>
        <button
          type="button"
          onClick={aoConfirmar}
          disabled={aCorrer}
          className={perigo ? "btn-secondary border-debt/40 text-debt hover:border-debt/70" : "btn-primary"}
        >
          {aCorrer ? "Um momento…" : botao}
        </button>
      </div>
    </Modal>
  );
}

/**
 * O menu da linha desaparece ao escolher, e com ele o botão a que o browser
 * devolveria o foco. Devolve-se aos três pontos da mesma linha.
 */
export function focarMenuDaLinha(idDaLinha: string) {
  requestAnimationFrame(() => {
    document.getElementById(idDaLinha)?.querySelector<HTMLButtonElement>("button[aria-expanded]")?.focus();
  });
}
