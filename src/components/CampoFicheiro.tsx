"use client";

/**
 * O campo de ficheiro de todos os formulários que enviam pela app.
 *
 * Diz se cabe **antes** de enviar: um pedido grande de mais é recusado pela
 * Vercel, e o que a pessoa via era o ecrã de erro com o formulário perdido.
 *
 * O travão é a validação do próprio browser (`setCustomValidity`), por isso
 * nenhum formulário precisa de saber dele: enquanto o campo não estiver bom, o
 * botão de enviar não envia e o foco volta aqui.
 *
 * Com `fotografia`, a imagem é reduzida e **troca-se no próprio campo**: guardar
 * e ler o recibo levam o mesmo ficheiro, sem trabalho a dobrar.
 */

import { forwardRef, useId, useRef, useState, type ComponentPropsWithoutRef } from "react";
import { ENVIO_MAX_BYTES, emMB, naoCabeNoEnvio } from "@/lib/limites-envio.mjs";
import { ehFotografia, precisaDeReduzir, reduzirFotografia } from "@/lib/reduzir-fotografia";

const A_PREPARAR = "A preparar a fotografia…";

export const CampoFicheiro = forwardRef<
  HTMLInputElement,
  Omit<ComponentPropsWithoutRef<"input">, "type" | "onChange"> & {
    /** Reduz a imagem escolhida antes de a enviar. */
    fotografia?: boolean;
    /** Que fazer quando não cabe, a seguir ao tamanho. */
    seNaoCouber?: string;
    /** Chamado sempre que a escolha muda. */
    aoEscolher?: () => void;
  }
>(function CampoFicheiro({ fotografia = false, seNaoCouber, aoEscolher, multiple, ...resto }, ref) {
  const [estado, setEstado] = useState<{ erro?: string; aPreparar?: boolean }>({});
  const vez = useRef(0);
  const ajudaId = useId();
  const erroId = useId();

  async function escolher(campo: HTMLInputElement) {
    const minha = ++vez.current;
    aoEscolher?.();
    campo.setCustomValidity("");
    setEstado({});

    const escolhido = campo.files?.[0];
    if (fotografia && escolhido && precisaDeReduzir(escolhido)) {
      campo.setCustomValidity(A_PREPARAR);
      setEstado({ aPreparar: true });
      const reduzido = await reduzirFotografia(escolhido);
      // Entretanto escolheu-se outro ficheiro: este já não interessa.
      if (minha !== vez.current) return;
      if (reduzido !== escolhido) {
        try {
          const troca = new DataTransfer();
          troca.items.add(reduzido);
          campo.files = troca.files;
        } catch {
          // Browser sem DataTransfer: fica o original, e o limite decide.
        }
      }
    }

    const grande = naoCabeNoEnvio(campo.files ?? []);
    const conselho =
      grande && fotografia && escolhido
        ? ehFotografia(escolhido)
          ? "Este navegador não conseguiu reduzir a fotografia. Escolhe-a em JPG ou tira uma captura de ecrã."
          : "Tira antes uma fotografia ao recibo."
        : seNaoCouber;
    const erro = grande ? [grande, conselho].filter(Boolean).join(" ") : undefined;
    campo.setCustomValidity(erro ?? "");
    setEstado({ erro });
  }

  return (
    <>
      <input
        {...resto}
        ref={ref}
        type="file"
        multiple={multiple}
        onChange={(e) => void escolher(e.currentTarget)}
        aria-invalid={estado.erro ? true : undefined}
        aria-describedby={estado.erro ? `${erroId} ${ajudaId}` : ajudaId}
      />
      <p id={ajudaId} className="mt-1.5 text-xs text-fg-faint">
        {multiple ? "Até " : fotografia ? "Fotografia ou PDF, até " : "Até "}
        {emMB(ENVIO_MAX_BYTES)}
        {multiple ? " no total." : fotografia ? ". As fotografias maiores são reduzidas antes de enviar." : "."}
      </p>
      <p role="status" className="text-xs text-fg-muted empty:hidden">
        {estado.aPreparar ? A_PREPARAR : null}
      </p>
      {estado.erro ? (
        <p id={erroId} role="alert" className="mt-1.5 text-xs text-debt">
          {estado.erro}
        </p>
      ) : null}
    </>
  );
});
