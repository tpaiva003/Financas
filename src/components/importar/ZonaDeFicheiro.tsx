"use client";

import { useEffect, useRef, useState } from "react";
import { CampoFicheiro } from "../CampoFicheiro";
import { Icone } from "../ui/Icones";

/**
 * O sítio grande onde se larga, ou se escolhe, o ficheiro a importar.
 *
 * **É o próprio campo de ficheiro, transparente, a cobrir a zona toda.** Largar,
 * tocar, teclado e a validação do tamanho são os do browser. O que se desenha
 * por baixo é só o aspeto.
 */
export function ZonaDeFicheiro({
  id,
  name,
  rotulo,
  accept,
  formatos,
  seNaoCouber,
}: {
  id: string;
  name: string;
  rotulo: string;
  accept: string;
  /** Que ficheiros servem, por palavras. */
  formatos: string;
  seNaoCouber: string;
}) {
  const campo = useRef<HTMLInputElement>(null);
  const [nomes, setNomes] = useState<string[]>([]);
  const [porCima, setPorCima] = useState(false);

  // Largado ao lado da zona, o browser abria o ficheiro no lugar da app.
  useEffect(() => {
    const travar = (e: DragEvent) => {
      if (e.target !== campo.current) e.preventDefault();
    };
    window.addEventListener("dragover", travar);
    window.addEventListener("drop", travar);
    return () => {
      window.removeEventListener("dragover", travar);
      window.removeEventListener("drop", travar);
    };
  }, []);

  const escolhido = nomes.length > 0;

  return (
    <div
      onDragEnter={() => setPorCima(true)}
      onDragLeave={() => setPorCima(false)}
      onDrop={() => setPorCima(false)}
      className={`relative flex min-h-[13rem] flex-col items-center justify-center rounded-inner border-2 border-dashed px-4 py-7 text-center transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-fg/60 ${
        porCima || escolhido ? "border-marca bg-marca/10" : "border-hair bg-panel2/40 hover:border-marca/60"
      }`}
    >
      <span className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-marca/15 text-marca-tinta">
        <Icone nome={escolhido ? "certo" : "ficheiro"} tamanho={22} />
      </span>
      <label htmlFor={id} className="max-w-full font-display text-lg font-semibold tracking-tight text-fg">
        {porCima ? "Larga aqui" : escolhido ? "Pronto a ler" : rotulo}
      </label>
      {escolhido ? (
        <>
          <ul className="mt-1 max-w-full text-sm text-fg">
            {nomes.map((n, i) => (
              <li key={`${n}-${i}`} className="break-words">{n}</li>
            ))}
          </ul>
          <p className="mt-1 text-[0.8125rem] text-fg-muted">Carrega aqui para trocar.</p>
        </>
      ) : (
        <>
          <p className="mt-1 hidden text-sm text-fg-muted [@media(pointer:fine)]:block">
            Arrasta para aqui ou carrega para escolher.
          </p>
          <p className="mt-1 text-sm text-fg-muted">{formatos}</p>
          <p className="mt-1 text-sm text-fg-muted">Nada entra sem confirmares.</p>
        </>
      )}
      <CampoFicheiro
        ref={campo}
        id={id}
        name={name}
        accept={accept}
        seNaoCouber={seNaoCouber}
        multiple
        required
        aoEscolher={() => setNomes(Array.from(campo.current?.files ?? [], (f) => f.name))}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0 file:cursor-pointer"
      />
    </div>
  );
}
