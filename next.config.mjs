import { ACTIONS_BODY_LIMIT } from "./src/lib/limites-envio.mjs";
import { SOURCE_NOINDEX } from "./src/lib/paginas-indexaveis.mjs";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Ler PDFs (extratos do cartão) acontece só no servidor. Estas bibliotecas
  // usam APIs de Node e não devem ser processadas pelo bundler.
  experimental: {
    serverComponentsExternalPackages: ["pdf-parse", "xlsx"],
    serverActions: { bodySizeLimit: ACTIONS_BODY_LIMIT },
  },
  // Cabeçalhos de segurança base, em tudo. O `noindex` vai em tudo menos nas
  // páginas que o sitemap anuncia: a lista é uma só, em `paginas-indexaveis`.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      {
        source: SOURCE_NOINDEX,
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
};

export default nextConfig;
