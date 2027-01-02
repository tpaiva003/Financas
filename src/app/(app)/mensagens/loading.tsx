/**
 * A espera das mensagens e dos pedidos de ajuda: a fronteira do `(app)` não
 * responde ao abrir um pedido a partir da lista. Ver `patrimonio/loading.tsx`.
 */
export default function Loading() {
  return (
    <div className="max-w-4xl space-y-6" aria-busy="true" aria-live="polite">
      <span className="sr-only">A carregar as mensagens…</span>

      <div>
        <div className="h-8 w-44 rounded bg-panel2" />
        <div className="mt-2 h-4 w-64 max-w-full rounded bg-panel2/60" />
      </div>

      <div className="card divide-y divide-hair2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="px-4 py-3.5 sm:px-5">
            <div className="h-4 w-56 max-w-full rounded bg-panel2" />
            <div className="mt-2 h-3 w-36 rounded bg-panel2/60" />
          </div>
        ))}
      </div>
    </div>
  );
}
