/**
 * Quanto cabe num envio de ficheiros à app. Um valor só, para todos.
 *
 * O tecto não é nosso: a Vercel recusa com 413 qualquer pedido a uma função
 * acima de ~4,5 MB, antes de o nosso código correr. A pessoa via o ecrã de erro
 * e perdia o formulário, enquanto a app prometia 8 e 15 MB que nunca passavam.
 *
 * O limite é do PEDIDO, não de cada ficheiro: quatro extratos de 2 MB são um
 * pedido de 8. Os 4 MB deixam folga para o resto do formulário.
 *
 * É `.mjs` porque o `next.config.mjs` também o lê. Os anexos do património não
 * passam por aqui: sobem direto ao Storage (ver `ANEXO_MAX_BYTES`).
 */
export const ENVIO_MAX_BYTES = 4 * 1024 * 1024;

/**
 * O `serverActions.bodySizeLimit`. Acima do nosso limite, para caber o resto do
 * formulário, e abaixo do da Vercel. No Next 14.2 só mede os campos de texto de
 * um formulário com ficheiros (é o que limita a confirmação de um extrato muito
 * comprido); as versões seguintes medem o pedido inteiro.
 */
export const ACTIONS_BODY_LIMIT = ENVIO_MAX_BYTES + 256 * 1024;

/** Um tamanho em MB como se escreve cá: "4 MB", "6,2 MB". @param {number} bytes */
export function emMB(bytes) {
  return `${String(Math.round((bytes / (1024 * 1024)) * 10) / 10).replace(".", ",")} MB`;
}

/**
 * O que dizer quando não cabe, ou `null` quando cabe.
 *
 * A mesma função no browser (antes de enviar) e no servidor.
 *
 * @param {ArrayLike<{ size: number }>} ficheiros
 * @returns {string | null}
 */
export function naoCabeNoEnvio(ficheiros) {
  const lista = Array.from(ficheiros);
  const total = lista.reduce((s, f) => s + f.size, 0);
  if (total <= ENVIO_MAX_BYTES) return null;
  // Arredondar para baixo do limite dava "tem 4 MB e o máximo é 4 MB".
  const tamanho = emMB(Math.max(total, ENVIO_MAX_BYTES + 0.1 * 1024 * 1024));
  return lista.length > 1
    ? `Os ficheiros somam ${tamanho} e cada envio leva no máximo ${emMB(ENVIO_MAX_BYTES)}. Envia menos de cada vez.`
    : `O ficheiro tem ${tamanho} e o máximo é ${emMB(ENVIO_MAX_BYTES)}.`;
}
