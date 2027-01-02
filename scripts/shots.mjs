/**
 * Capturas de ecrã da landing.
 *
 * As imagens da página pública são a app a sério, com os dados de exemplo do
 * modo mock. Isso é uma promessa que envelhece: muda-se um ecrã, e a landing
 * passa a mostrar um produto que já não existe. Este script volta a tirá-las
 * todas, sempre iguais, para essa promessa se poder manter com um comando.
 *
 * Correr com a app já a servir em http://localhost:3000, em modo mock:
 *
 *     APP_DATA_MODE=mock AUTH_URL=http://localhost:3000 npm run build
 *     APP_DATA_MODE=mock AUTH_URL=http://localhost:3000 npm start &
 *     npm run shots
 *
 * Precisa do Playwright e do Chromium, que NÃO estão nas dependências do
 * projeto de propósito (só servem para isto, e são pesados):
 *
 *     npm i -D playwright && npx playwright install chromium
 *
 * Se a máquina já tiver um Chromium noutro sítio, aponta-lhe com
 * `SHOTS_CHROMIUM=/caminho/para/chromium npm run shots`.
 *
 * O `sharp` já é dependência, porque o Next também o usa para otimizar imagens.
 *
 * AVISO: só funciona contra o modo mock. As capturas vão para uma página
 * pública e os dados de duas pessoas reais não têm nada que lá estar.
 *
 * Cada cena é tirada NOS DOIS TEMAS, e a landing mostra sempre **o contrário**
 * do tema em que o visitante está: página escura, capturas claras; página
 * clara, capturas escuras. É o que dá contraste máximo em qualquer dos casos,
 * em vez de escuro sobre escuro (uma mancha) ou branco sobre papel (um
 * retângulo a flutuar).
 *
 * Os ficheiros saem com sufixo `-claro` e `-escuro`, pelo tema DA CAPTURA e não
 * pelo tema da página onde aparece. A classe `.screen` no globals.css, que
 * pinta o interior das molduras, tem de inverter da mesma maneira: se as duas
 * coisas se desencontrarem, fica uma orla da cor errada à volta da imagem.
 *
 * O peso no disco duplica, o peso para quem visita não: as capturas do tema que
 * não está a ser usado ficam em `display: none` e com `loading="lazy"`, e o
 * browser não vai buscar imagens que nunca chegam a aparecer.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import sharp from "sharp";

const BASE = process.env.SHOTS_BASE ?? "http://localhost:3000";
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DESTINO = path.join(RAIZ, "public", "landing");
const TEMP = path.join(RAIZ, ".shots-tmp");
const EMAIL = process.env.SHOTS_EMAIL ?? "tiago@example.com";
const PALAVRA = process.env.SHOTS_PASSWORD ?? "demo1234";

/** Extrato de exemplo, escrito à maneira de um banco português. */
const EXTRATO = `Extrato de conta - Agosto 2026
Conta: **** 4471

Data movimento;Data valor;Descricao;Valor;Saldo
20-08-2026;20-08-2026;COMPRA 4471 CONTINENTE MATOSINHOS;-64,32;1284,55
21-08-2026;21-08-2026;GALP AREIAS PORTO;-58,10;1226,45
22-08-2026;22-08-2026;PAG SERV EDP COMERCIAL;-71,84;1154,61
23-08-2026;23-08-2026;COMPRA PINGO DOCE BOAVISTA;-41,27;1113,34
24-08-2026;24-08-2026;NETFLIX.COM;-13,99;1099,35
25-08-2026;25-08-2026;COMPRA 4471 RESTAURANTE CAIS;-52,40;1046,95
26-08-2026;26-08-2026;CP COMBOIOS DE PORTUGAL;-31,20;1015,75
`;

fs.mkdirSync(DESTINO, { recursive: true });
fs.mkdirSync(TEMP, { recursive: true });
const ficheiroExtrato = path.join(TEMP, "extrato-exemplo.csv");
fs.writeFileSync(ficheiroExtrato, EXTRATO);

// `SHOTS_CHROMIUM` serve para ambientes que já trazem um Chromium instalado
// noutro sítio (contentores, CI). Sem ela, usa-se o que o Playwright descarrega.
const browser = await chromium.launch(
  {
    // As datas dos campos seguem a língua do browser, e a app fala português.
    args: ["--lang=pt-PT"],
    env: { ...process.env, LANGUAGE: "pt_PT", LANG: "pt_PT.UTF-8" },
    ...(process.env.SHOTS_CHROMIUM ? { executablePath: process.env.SHOTS_CHROMIUM } : {}),
  },
);

/** `tema` é "light" ou "dark", como a app os guarda. */
async function entrar(viewport, tema) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, locale: "pt-PT", colorScheme: tema });
  const p = await ctx.newPage();
  await p.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  // O tema tem de ficar GRAVADO, não posto no <html> à mão: cada `goto` é um
  // carregamento inteiro, e o script que corre antes de pintar volta a ler
  // esta chave. Sem isto, a primeira página saía num tema e as seguintes noutro.
  await p.evaluate((t) => localStorage.setItem("rachar-tema", t), tema);
  await p.waitForSelector("#email", { state: "visible" });
  await p.waitForTimeout(700); // o formulário é um componente de cliente
  await p.fill("#email", EMAIL);
  await p.fill("#password", PALAVRA);
  await p.click('button[type="submit"]');
  await p.waitForURL("**/dashboard", { timeout: 45_000 });
  await p.evaluate((t) => document.documentElement.setAttribute("data-theme", t), tema);
  return { ctx, p };
}

/** Põe o elemento perto do topo do ecrã, com a `folga` pedida por cima. */
async function ancorar(p, texto, folga) {
  const el = p.getByText(texto, { exact: false }).first();
  await el.waitFor({ state: "attached", timeout: 20_000 });
  await el.evaluate((node, f) => {
    window.scrollTo({ top: node.getBoundingClientRect().top + window.scrollY - f, behavior: "instant" });
  }, folga);
  await p.waitForTimeout(700);
}

/** A área de conteúdo, sem a barra lateral, na proporção da moldura (1480 x 924). */
async function recortar(p, destino) {
  const { x, width } = await p.locator("main").boundingBox();
  await p.screenshot({ path: destino, clip: { x, y: 0, width, height: Math.round((width * 924) / 1480) } });
}

async function preVisualizarImport(p) {
  await p.goto(`${BASE}/importar`, { waitUntil: "networkidle" });
  await p.setInputFiles('input[type="file"]', ficheiroExtrato);
  await p.getByRole("button", { name: /Ler o ficheiro/i }).click();
  // Um extrato desconhecido pede primeiro para confirmar as colunas.
  const linha = p.getByText("COMPRA 4471 CONTINENTE").first();
  const continuar = p.getByRole("button", { name: /continuar/i });
  await linha.or(continuar).first().waitFor({ timeout: 20_000 });
  if (await continuar.count()) await continuar.click();
  await p.getByRole("button", { name: /^(Guardar|Importar) \d/ }).first().waitFor({ timeout: 20_000 });
  await p.waitForTimeout(1200);
}

const TEMAS = [
  { tema: "light", sufixo: "claro" },
  { tema: "dark", sufixo: "escuro" },
];

for (const { tema, sufixo } of TEMAS) {
  // ------------------------------------------------------------- desktop
  {
    const { ctx, p } = await entrar({ width: 1440, height: 900 }, tema);

    await preVisualizarImport(p);
    // A prova está nas linhas já classificadas, não no cabeçalho do passo.
    await ancorar(p, "COMPRA 4471 CONTINENTE", 210);
    await recortar(p, path.join(TEMP, `importar-d-${sufixo}.png`));

    await p.goto(`${BASE}/patrimonio`, { waitUntil: "networkidle" });
    await p.waitForTimeout(700);
    await recortar(p, path.join(TEMP, `carteira-d-${sufixo}.png`));

    await p.goto(`${BASE}/relatorios`, { waitUntil: "networkidle" });
    await p.waitForTimeout(700);
    await recortar(p, path.join(TEMP, `analise-d-${sufixo}.png`));

    await ctx.close();
  }

  // ------------------------------------------------------------ telemóvel
  {
    const { ctx, p } = await entrar({ width: 390, height: 844 }, tema);

    await preVisualizarImport(p);
    await ancorar(p, "COMPRA 4471 CONTINENTE", 150);
    await p.screenshot({ path: path.join(TEMP, `importar-m-${sufixo}.png`) });

    await p.goto(`${BASE}/patrimonio`, { waitUntil: "networkidle" });
    await ancorar(p, "Património líquido", 110);
    await p.screenshot({ path: path.join(TEMP, `carteira-m-${sufixo}.png`) });

    await p.goto(`${BASE}/relatorios`, { waitUntil: "networkidle" });
    await ancorar(p, "Total nos últimos", 110);
    await p.screenshot({ path: path.join(TEMP, `analise-m-${sufixo}.png`) });

    await ctx.close();
  }
}

await browser.close();

// ------------------------------------------------------------- otimização
async function gravar(origem, nome, largura) {
  const destino = path.join(DESTINO, `${nome}.webp`);
  await sharp(path.join(TEMP, origem))
    .resize({ width: largura, withoutEnlargement: true })
    .webp({ quality: 82, effort: 6 })
    .toFile(destino);
  const kb = Math.round(fs.statSync(destino).size / 1024);
  // Orçamento: nenhuma captura passa dos 90 KB. Se passar, corta-se o
  // recorte; não se aumenta o orçamento.
  console.log(`${nome}.webp  ${kb} KB${kb > 90 ? "  <-- ACIMA DO ORÇAMENTO" : ""}`);
}

for (const { sufixo } of TEMAS) {
  await gravar(`importar-d-${sufixo}.png`, `importar-desktop-${sufixo}`, 1480);
  await gravar(`carteira-d-${sufixo}.png`, `carteira-desktop-${sufixo}`, 1480);
  await gravar(`analise-d-${sufixo}.png`, `analise-desktop-${sufixo}`, 1480);
  await gravar(`importar-m-${sufixo}.png`, `importar-mobile-${sufixo}`, 780);
  await gravar(`carteira-m-${sufixo}.png`, `carteira-mobile-${sufixo}`, 780);
  await gravar(`analise-m-${sufixo}.png`, `analise-mobile-${sufixo}`, 780);
}

fs.rmSync(TEMP, { recursive: true, force: true });
console.log("Capturas prontas em public/landing.");
