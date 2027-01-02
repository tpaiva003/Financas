/**
 * Um gerador pseudoaleatório de semente fixa, só para testes.
 *
 * Os testes por propriedades precisam de muitos casos e de poderem repetir-se:
 * com `Math.random` uma falha aparecia uma vez e nunca mais ninguém a via.
 * É o mulberry32, que cabe em cinco linhas e poupa uma dependência.
 */

export interface Gerador {
  /** Inteiro entre `min` e `max`, os dois incluídos. */
  inteiro(min: number, max: number): number;
  escolhe<T>(lista: readonly T[]): T;
  baralha<T>(lista: readonly T[]): T[];
}

export function gerador(semente: number): Gerador {
  let s = semente >>> 0;
  const proximo = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const inteiro = (min: number, max: number) => min + Math.floor(proximo() * (max - min + 1));
  return {
    inteiro,
    escolhe: (lista) => lista[inteiro(0, lista.length - 1)]!,
    baralha: (lista) => {
      const out = [...lista];
      for (let i = out.length - 1; i > 0; i--) {
        const j = inteiro(0, i);
        [out[i], out[j]] = [out[j]!, out[i]!];
      }
      return out;
    },
  };
}
