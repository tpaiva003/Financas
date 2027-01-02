"use client";

/**
 * Uma opção de um `MenuDeLinha` que abre um diálogo.
 *
 * O menu desmonta-se assim que se escolhe, e com ele o botão que tinha o foco:
 * ao fechar o diálogo, o browser já não tinha a quem o devolver. Passa-se antes
 * ao botão dos três pontos, que fica na página.
 */
export function OpcaoDoMenu({
  aoEscolher,
  perigo = false,
  children,
}: {
  aoEscolher: () => void;
  perigo?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      className={`menu-item min-h-[2.5rem] ${perigo ? "text-debt hover:text-debt" : ""}`}
      onClick={(e) => {
        const pontos = e.currentTarget.closest(".menu")?.previousElementSibling;
        if (pontos instanceof HTMLElement) pontos.focus();
        aoEscolher();
      }}
    >
      {children}
    </button>
  );
}
