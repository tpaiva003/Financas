"use client";

import { useFormStatus } from "react-dom";

export function BuscarCotacao() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-secondary">
      {pending ? "A buscar…" : "Buscar cotação de agora"}
    </button>
  );
}
