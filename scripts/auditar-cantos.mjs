/**
 * Mede os cantos encaixados da app, no browser.
 *
 * A regra: um canto arredondado dentro de outro só assenta se os dois
 * partilharem o centro — `raio de dentro = raio de fora − folga`, com a borda
 * a contar como folga. Com folga a mais, trava em metade do raio de fora; com
 * folga a mais do dobro, já ninguém lê os dois em conjunto e o de dentro é
 * livre. Quando a conta não fecha, a distância entre as duas curvas aperta e
 * alarga ao longo do canto, e lê-se como desalinhado sem se saber porquê.
 *
 * Percorre o DOM de cada rota, encontra cada elemento arredondado cujo
 * antepassado arredondado mais próximo o encaixa, e compara o raio que tem com
 * o que devia ter. Conta cantos, não componentes: o mesmo cartão repetido
 * doze vezes num ecrã são doze medições.
 *
 * Correr com a app já a servir em http://localhost:3100, em modo mock:
 *
 *     APP_DATA_MODE=mock AUTH_URL=http://localhost:3100 npm run build
 *     APP_DATA_MODE=mock AUTH_URL=http://localhost:3100 npx next start -p 3100 &
 *     npm run cantos
 *
 * `ROTAS` escolhe as rotas (separadas por vírgulas) e `PUBLICO=1` salta a
 * autenticação, para medir a landing e o login.
 *
 * Precisa do Playwright e de um Chromium, que não são dependências do projeto
 * (ver o `scripts/shots.mjs`, que tem o mesmo requisito). `CHROMIUM` aponta
 * para o executável.
 *
 * O que corre no `npm run test` é a escada de raios, em
 * `src/app/raios-encaixados.test.ts`: este script é a medição a sério, aquele
 * é a guarda que não precisa de browser.
 */
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";

const BASE = "http://localhost:3100";
const CHROME = process.env.CHROMIUM ?? "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome";
const OUT = process.argv[2] ?? "cantos.json";

/** As rotas da app, ou as que o `ROTAS` disser. */
const TODAS = [
  "/dashboard", "/acertos", "/despesas", "/despesas/nova", "/rendimentos",
  "/importar", "/recorrentes", "/relatorios", "/relatorios/categorias",
  "/relatorios/evolucao", "/relatorios/patrimonio", "/patrimonio",
  "/patrimonio/ativos", "/patrimonio/dividas", "/patrimonio/dcf",
  "/patrimonio/avaliacoes", "/patrimonio/fire", "/patrimonio/importar",
  "/ambiente", "/ajuda", "/metas",
];
const ROTAS = (process.env.ROTAS ?? "").split(",").filter(Boolean);
if (ROTAS.length === 0) ROTAS.push(...TODAS);
const PUBLICO = process.env.PUBLICO === "1";

/** Corre dentro da página: devolve os pares (filho arredondado, pai arredondado). */
const AUDITAR = () => {
  /** O raio de um canto, em px, já resolvido pelo browser. */
  function raios(cs) {
    const n = (v) => parseFloat(v) || 0;
    return {
      tl: n(cs.borderTopLeftRadius),
      tr: n(cs.borderTopRightRadius),
      bl: n(cs.borderBottomLeftRadius),
      br: n(cs.borderBottomRightRadius),
    };
  }
  /** Tem superfície própria? Um canto só se vê se houver fundo, borda ou corte. */
  function temSuperficie(cs) {
    const fundo = cs.backgroundColor !== "rgba(0, 0, 0, 0)" && cs.backgroundColor !== "transparent";
    const borda = parseFloat(cs.borderTopWidth) > 0 || parseFloat(cs.borderLeftWidth) > 0;
    const anel = cs.boxShadow && cs.boxShadow !== "none";
    const corta = cs.overflow === "hidden" || cs.overflowX === "hidden";
    const img = cs.backgroundImage !== "none";
    return fundo || borda || anel || corta || img;
  }

  const todos = [...document.querySelectorAll("*")];
  const info = new Map();
  for (const el of todos) {
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0) continue;
    const r = raios(cs);
    const maior = Math.max(r.tl, r.tr, r.bl, r.br);
    if (maior <= 0) continue;
    const box = el.getBoundingClientRect();
    if (box.width < 8 || box.height < 8) continue;
    info.set(el, { cs, r, box, superficie: temSuperficie(cs) });
  }

  const achados = [];
  for (const [el, filho] of info) {
    if (!filho.superficie) continue;
    // O antepassado arredondado mais próximo que tenha superfície própria.
    let pai = null, paiEl = null;
    for (let p = el.parentElement; p; p = p.parentElement) {
      const d = info.get(p);
      if (d && d.superficie) { pai = d; paiEl = p; break; }
    }
    if (!pai) continue;

    const R = Math.max(pai.r.tl, pai.r.tr, pai.r.bl, pai.r.br);
    const rFilho = Math.max(filho.r.tl, filho.r.tr, filho.r.bl, filho.r.br);
    // Pílulas e círculos (raio >= metade do lado mais curto) não têm o
    // problema: a curva é o próprio lado.
    const pilula = (b, raio) => raio >= Math.min(b.width, b.height) / 2 - 0.6;
    if (pilula(pai.box, R) || pilula(filho.box, rFilho)) continue;

    const folgas = {
      esq: filho.box.left - pai.box.left,
      dir: pai.box.right - filho.box.right,
      topo: filho.box.top - pai.box.top,
      baixo: pai.box.bottom - filho.box.bottom,
    };
    if (Object.values(folgas).some((f) => f < -0.5)) continue; // transborda

    // Só os cantos onde o filho encosta de facto: as duas folgas do canto
    // iguais e pequenas (até ao raio do pai — acima disso a regra do vídeo
    // diz que o filho pode ter raio próprio).
    const cantos = [
      ["superior esquerdo", folgas.esq, folgas.topo, pai.r.tl, filho.r.tl],
      ["superior direito", folgas.dir, folgas.topo, pai.r.tr, filho.r.tr],
      ["inferior esquerdo", folgas.esq, folgas.baixo, pai.r.bl, filho.r.bl],
      ["inferior direito", folgas.dir, folgas.baixo, pai.r.br, filho.r.br],
    ];
    for (const [nome, fa, fb, Rc, rc] of cantos) {
      if (Rc <= 0) continue;
      if (Math.abs(fa - fb) > 1) continue;      // não é um encaixe simétrico
      const folga = (fa + fb) / 2;
      if (folga > 2.5 * Rc) continue;           // longe demais para encaixar
      achados.push({
        canto: nome,
        folga: +folga.toFixed(1),
        raioPai: +Rc.toFixed(1),
        raioFilho: +rc.toFixed(1),
        pai: (paiEl.getAttribute("class") || paiEl.tagName).slice(0, 90),
        filho: (el.getAttribute("class") || el.tagName).slice(0, 90),
        texto: (el.textContent || "").trim().slice(0, 40),
      });
    }
  }
  return achados;
};

const browser = await chromium.launch({ executablePath: CHROME });
const resultados = [];

for (const [vp, nome] of [[{ width: 1280, height: 1000 }, "desktop"], [{ width: 390, height: 844 }, "telemovel"]]) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  if (!PUBLICO) {
    await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
    await page.fill('input[type="email"]', "tiago@example.com");
    await page.fill('input[type="password"]', "demo1234");
    await page.click('button[type="submit"]');
    await page.waitForURL(/dashboard|saldo/, { timeout: 60000 });
  }

  for (const rota of ROTAS) {
    try {
      await page.goto(`${BASE}${rota}`, { waitUntil: "networkidle", timeout: 30000 });
      await page.waitForTimeout(350);
      const achados = await page.evaluate(AUDITAR);
      for (const a of achados) resultados.push({ ...a, rota, vista: nome });
    } catch (e) {
      resultados.push({ rota, vista: nome, erro_rota: String(e).slice(0, 120) });
    }
  }
  await ctx.close();
}

await browser.close();
writeFileSync(OUT, JSON.stringify(resultados, null, 2));

/**
 * O raio que o canto de dentro devia ter, pelo modelo do vídeo.
 *
 *   folga <= R/2   → concêntrico: R − folga (os dois cantos partilham o centro)
 *   folga <= 2R    → travado em R/2: abaixo disto a curva de dentro ficava
 *                    demasiado apertada para o que a de fora sugere
 *   folga >  2R    → livre: a esta distância o canto de dentro já não se lê
 *                    contra o de fora, e pode ter o raio que quiser
 */
function idealDe(R, folga) {
  if (folga <= R / 2 + 0.5) return { ideal: Math.max(0, R - folga), zona: "concêntrico" };
  if (folga <= 2 * R + 0.5) return { ideal: R / 2, zona: "travado em metade" };
  return { ideal: null, zona: "livre" };
}

const TOLERANCIA = 1.5; // px: abaixo disto ninguém vê, e o browser arredonda

const porPar = new Map();
let livres = 0, certos = 0, total = 0;
for (const r of resultados) {
  if (r.erro_rota) continue;
  total += 1;
  const { ideal, zona } = idealDe(r.raioPai, r.folga);
  if (ideal === null) { livres += 1; continue; }
  const erro = +(r.raioFilho - ideal).toFixed(1);
  if (Math.abs(erro) < TOLERANCIA) { certos += 1; continue; }
  const chave = `${r.pai} >>> ${r.filho}`;
  if (!porPar.has(chave)) porPar.set(chave, { ...r, ideal, zona, erro, ocorrencias: 0, rotas: new Set() });
  const g = porPar.get(chave);
  g.ocorrencias += 1;
  g.rotas.add(r.rota);
}

const lista = [...porPar.values()].sort((a, b) => Math.abs(b.erro) - Math.abs(a.erro));
const fora = [...porPar.values()].reduce((n, g) => n + g.ocorrencias, 0);
console.log(`${total} cantos encaixados medidos`);
console.log(`  ${certos} já certos · ${livres} com folga grande (livres) · ${fora} fora da regra, em ${porPar.size} componentes\n`);
for (const g of lista) {
  console.log(`${g.erro > 0 ? "+" : ""}${g.erro}px  [${g.zona}]  pai r=${g.raioPai}, folga=${g.folga} → filho r=${g.raioFilho}, devia ser ${g.ideal}`);
  console.log(`   pai:   ${g.pai}`);
  console.log(`   filho: ${g.filho}  "${g.texto}"`);
  console.log(`   ${g.ocorrencias}x · ${[...g.rotas].slice(0, 5).join(", ")}${g.rotas.size > 5 ? "…" : ""}\n`);
}
