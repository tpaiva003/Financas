import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/email/send";
import { PAGINAS_INDEXAVEIS } from "@/lib/paginas-indexaveis.mjs";

/**
 * O sitemap, gerado pelo Next em /sitemap.xml.
 *
 * Só o que é para ser ENCONTRADO: a landing e as páginas legais. O /login e o
 * /recuperar são públicos mas são portas de serviço — quem lá precisa de ir já
 * cá está, e um resultado de pesquisa a apontar para um formulário de login
 * não ajuda ninguém a perceber o que a app é.
 *
 * A lista é a mesma que tira o `noindex` do cabeçalho.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  return PAGINAS_INDEXAVEIS.map((caminho) => ({
    url: `${base}${caminho}`,
    changeFrequency: caminho === "/" ? "weekly" : "monthly",
    priority: caminho === "/" ? 1 : 0.3,
  }));
}
