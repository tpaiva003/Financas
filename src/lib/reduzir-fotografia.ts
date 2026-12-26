/**
 * Reduzir a fotografia de um recibo no browser, antes de a enviar.
 *
 * Uma fotografia de telemóvel anda pelos 3 a 8 MB e o envio leva 4. O recibo não
 * precisa disso: precisa de se ler.
 *
 * **Por área, não pelo lado maior.** Um talão digitalizado é muito comprido e
 * estreito, e encolhê-lo até o lado maior caber deixava as letras ilegíveis.
 *
 * **Nunca piora a situação.** Se o browser não souber abrir a imagem (HEIC fora
 * do Safari), se não houver canvas ou se o resultado ficar maior, segue o
 * original, e é o limite do envio que decide.
 */

import { ENVIO_MAX_BYTES } from "./limites-envio.mjs";

/** ~5 megapíxeis: uma folha A4 fica a mais de 200 pontos por polegada. */
export const AREA_MAX = 5_200_000;
/** Acima disto, a leitura assistida recusa a imagem. */
export const LADO_MAX = 7_900;
/** Abaixo disto não vale a pena mexer numa imagem que toda a gente abre. */
export const SEM_REDUZIR_ATE = 1024 * 1024;
/** A partir de que tamanho ainda se tenta comprimir mais. */
export const ALVO_BYTES = ENVIO_MAX_BYTES / 2;
const QUALIDADES = [0.85, 0.75, 0.6];

const ABRE_EM_TODO_O_LADO = ["image/jpeg", "image/png", "image/webp", "image/gif"];

export function ehFotografia(f: { type: string; name: string }): boolean {
  // O HEIC chega muitas vezes sem tipo nenhum.
  return f.type.startsWith("image/") || (!f.type && /\.(hei[cf]|jpe?g|png|webp)$/i.test(f.name));
}

/** Vale a pena passar pelo canvas? O HEIC sim, sempre: quase nada o abre. */
export function precisaDeReduzir(f: { type: string; name: string; size: number }): boolean {
  if (!ehFotografia(f)) return false;
  return f.size > SEM_REDUZIR_ATE || !ABRE_EM_TODO_O_LADO.includes(f.type);
}

export function medidasReduzidas(largura: number, altura: number) {
  const escala = Math.min(
    1,
    Math.sqrt(AREA_MAX / (largura * altura)),
    LADO_MAX / Math.max(largura, altura),
  );
  return {
    largura: Math.max(1, Math.round(largura * escala)),
    altura: Math.max(1, Math.round(altura * escala)),
  };
}

export async function reduzirFotografia(original: File): Promise<File> {
  if (!precisaDeReduzir(original)) return original;
  const url = URL.createObjectURL(original);
  try {
    // Por <img> e não por createImageBitmap: aplica a rotação que o telemóvel
    // gravou na fotografia em todos os browsers, e no Safari abre HEIC.
    const img = new Image();
    img.src = url;
    await img.decode();
    if (!img.naturalWidth || !img.naturalHeight) return original;

    const { largura, altura } = medidasReduzidas(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = largura;
    canvas.height = altura;
    const ctx = canvas.getContext("2d");
    if (!ctx) return original;
    // O JPEG não tem transparência: sem isto, um PNG transparente sai preto.
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, largura, altura);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, largura, altura);

    let melhor: Blob | null = null;
    for (const q of QUALIDADES) {
      const b = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", q));
      if (b && b.type === "image/jpeg" && (!melhor || b.size < melhor.size)) melhor = b;
      if (melhor && melhor.size <= ALVO_BYTES) break;
    }
    // Liberta já a memória: no iPhone, os canvas contam para um tecto apertado.
    canvas.width = canvas.height = 0;

    if (!melhor) return original;
    if (melhor.size >= original.size && ABRE_EM_TODO_O_LADO.includes(original.type)) return original;
    const nome = `${original.name.replace(/\.[^.]*$/, "") || "recibo"}.jpg`;
    return new File([melhor], nome, { type: "image/jpeg", lastModified: original.lastModified });
  } catch {
    return original;
  } finally {
    URL.revokeObjectURL(url);
  }
}
