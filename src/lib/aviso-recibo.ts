/**
 * O que correu mal com o recibo, em código fechado.
 *
 * A despesa grava-se sempre, com ou sem recibo, e a pessoa é levada para outra
 * página: o aviso tem de atravessar esse redirecionamento. Vai no URL só o
 * código; o texto vive aqui, para ninguém pôr palavras na boca da app com uma
 * ligação feita à mão.
 */
export const AVISOS_RECIBO = {
  "recibo-falhou": "O recibo não ficou guardado: não conseguimos enviá-lo agora.",
  "recibo-tipo": "O recibo não ficou guardado: este tipo de ficheiro não é aceite. Usa uma fotografia ou um PDF.",
} as const;

export type AvisoRecibo = keyof typeof AVISOS_RECIBO;

export function lerAvisoRecibo(valor: unknown): AvisoRecibo | null {
  return typeof valor === "string" && Object.hasOwn(AVISOS_RECIBO, valor)
    ? (valor as AvisoRecibo)
    : null;
}
