/**
 * Os cabeçalhos de segurança, num sítio só, para se poderem testar.
 *
 * A política de conteúdo diz ao browser de onde a app carrega coisas: dela
 * própria e do Supabase (recibos e documentos). O `unsafe-inline` nos scripts
 * fica porque o Next escreve scripts na página e o tema se aplica antes de ela
 * pintar; tirá-lo obrigava todas as páginas a deixar de ser estáticas.
 *
 * Em desenvolvimento o Next precisa de `eval` e de um WebSocket para atualizar
 * a página sozinha.
 */
const SUPABASE = "https://*.supabase.co";

export function politicaDeConteudo({ dev = false } = {}) {
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${SUPABASE}`,
    "font-src 'self' data:",
    `connect-src 'self' ${SUPABASE}${dev ? " ws:" : ""}`,
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

/** O que a app não usa fica desligado, também para o que se lhe meta dentro. */
export function cabecalhosDeSeguranca(opcoes) {
  return [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
    { key: "Content-Security-Policy", value: politicaDeConteudo(opcoes) },
  ];
}
