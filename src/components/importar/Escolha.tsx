/** Uma de duas ou três opções, lado a lado. */
export function Escolha({
  ativa,
  aoEscolher,
  children,
}: {
  ativa: boolean;
  aoEscolher: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={ativa}
      onClick={aoEscolher}
      className={`min-h-[2.75rem] min-w-0 rounded-inner border px-3 py-2 text-sm transition-colors ${
        ativa
          ? "border-marca bg-marca/15 font-medium text-marca-tinta"
          : "border-hair text-fg-muted hover:text-fg"
      }`}
    >
      {children}
    </button>
  );
}
