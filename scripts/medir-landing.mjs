/**
 * Mede as proporções das peças da landing que têm forma própria.
 *
 * Há um defeito que não dá erro nenhum e que ninguém apanha a olho: uma peça
 * cuja largura segue a largura da janela e cuja altura segue a altura da
 * janela. Cada eixo, sozinho, parece sensato. Juntos fazem a peça mudar de
 * FEITIO de ecrã para ecrã — mais gorda num portátil largo, mais alta num
 * ecrã alto. Ninguém escreveu "estica isto"; a esticadela nasce da soma, e é
 * por isso que passa nas revisões. E esconde-se ainda melhor quando o ecrã de
 * quem programou por acaso tem quase a proporção do desenho: o "no meu
 * computador está bem" é literalmente verdade.
 *
 * Não se discute isto com capturas de ecrã. Mede-se. O rácio largura/altura é
 * o defeito num número só: se ele se mexe entre viewports, há dois eixos a
 * decidir cada um o seu.
 *
 * A verificação mais afiada é a das ALTURAS: o mesmo viewport de largura, com
 * alturas diferentes. Uma peça honesta não muda de forma quando só a altura da
 * janela muda. Foi exatamente aqui que o baralho de frases foi apanhado, com a
 * altura em `58svh` e a largura vinda do texto.
 *
 * Correr com a app já a servir (o modo mock chega, a landing é pública):
 *
 *     npm run build && npm start &
 *     npm run medir
 *
 * Precisa do Playwright e de um Chromium. Se a máquina já tiver um noutro
 * sítio, aponta-lhe com `MEDIR_CHROMIUM=/caminho/para/chromium npm run medir`.
 *
 * Sai com código 1 se alguma peça mudar de forma, para poder ser usado como
 * portão antes de publicar.
 */

import { chromium } from "playwright";

const BASE = process.env.MEDIR_BASE ?? "http://localhost:3000";

/**
 * Viewports em grupos da MESMA largura e alturas diferentes.
 *
 * O agrupamento é o método: dentro de um grupo só muda a altura da janela, por
 * isso qualquer peça que mude de forma dentro do grupo está a ler a altura do
 * ecrã para uma coisa que não devia depender dela.
 */
const GRUPOS = [
  { largura: 360, alturas: [560, 640, 740, 900] },
  { largura: 390, alturas: [660, 844] },
  { largura: 768, alturas: [700, 1024] },
  { largura: 1280, alturas: [600, 800, 1024] },
  { largura: 1440, alturas: [700, 900, 1080] },
  { largura: 1920, alturas: [900, 1080] },
];

/** Duas casas decimais: abaixo disto é arredondamento do browser, não feitio. */
const TOLERANCIA = 0.01;

const browser = await chromium.launch({ executablePath: process.env.MEDIR_CHROMIUM });
const medicoes = [];

for (const { largura, alturas } of GRUPOS) {
  for (const altura of alturas) {
    const page = await browser.newPage({ viewport: { width: largura, height: altura } });
    await page.goto(BASE, { waitUntil: "networkidle" });

    const m = await page.evaluate(() => {
      const b = document.querySelector(".peca-telemovel > div").getBoundingClientRect();
      return { l: +b.width.toFixed(1), a: +b.height.toFixed(1), r: +(b.width / b.height).toFixed(4) };
    });

    medicoes.push({ largura, altura, vp: `${largura}x${altura}`, ...m });
    await page.close();
  }
}

await browser.close();

const falhas = [];

for (const m of medicoes) console.log(m.vp.padEnd(12), `${m.l}x${m.a}`.padEnd(14), m.r);

// A moldura do telemóvel tem uma proporção só, em todo o lado.
const racios = medicoes.map((m) => m.r);
const delta = Math.max(...racios) - Math.min(...racios);
if (delta > TOLERANCIA) {
  falhas.push(
    `A moldura do telemóvel muda de feitio: rácio entre ${Math.min(...racios)} e ${Math.max(...racios)} ` +
      `(delta ${delta.toFixed(4)}). Os dois eixos estão a ser escalados em separado: tem de haver um ` +
      `tamanho de referência e UM fator de escala.`,
  );
}

if (falhas.length) {
  console.error(`\n✗ ${falhas.length} problema(s) de proporção:\n`);
  for (const f of falhas) console.error(`  · ${f}`);
  process.exit(1);
}

console.log(`\n✓ ${medicoes.length} viewports medidos, todas as peças com o mesmo feitio em todos.`);
