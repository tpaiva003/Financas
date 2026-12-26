/**
 * As páginas que um motor de busca pode guardar. Mais nenhuma.
 *
 * É `.mjs` porque o `next.config.mjs` a lê antes de haver TypeScript, e é uma
 * lista só porque eram duas a dizer o contrário uma da outra: o sitemap
 * anunciava a landing e o cabeçalho `X-Robots-Tag` mandava esquecê-la. O
 * sitemap e o cabeçalho saem agora os dois daqui (`app/seo.test.ts` cruza-os).
 *
 * Por omissão, tudo leva `noindex`: uma rota nova nasce escondida.
 */
export const PAGINAS_INDEXAVEIS = Object.freeze(["/", "/privacidade", "/termos"]);

/**
 * O `source` do Next que apanha tudo MENOS as páginas de cima.
 *
 * Exclui em vez de repor (`index` por cima de `noindex`): se alguma camada
 * juntasse os dois valores em vez de ficar com o último, um motor de busca
 * obedecia ao mais restritivo e a landing voltava a desaparecer em silêncio.
 */
export const SOURCE_NOINDEX = `/((?!${PAGINAS_INDEXAVEIS.map((p) =>
  p.slice(1).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
)
  .map((p) => `${p}$`)
  .join("|")}).*)`;
