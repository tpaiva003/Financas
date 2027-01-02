"use client";

import { useFormStatus } from "react-dom";

/** O botão que envia um formulário e diz que está a trabalhar. */
export function BotaoDeEnvio({
  children,
  aEnviar = "Um momento…",
  className = "btn-primary",
}: {
  children: React.ReactNode;
  aEnviar?: string;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={className}>
      {pending ? aEnviar : children}
    </button>
  );
}
