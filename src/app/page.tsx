import Link from "next/link";
import { ContactForm } from "@/components/ContactForm";
import { FilaDeEspera } from "@/components/FilaDeEspera";
import { Icone } from "@/components/ui/Icones";
import { Empresa } from "@/components/Empresa";
import { BrandMark } from "@/components/BrandMark";
import { Reveal } from "@/components/landing/Reveal";
import { ScrollState } from "@/components/ScrollState";
import { ThemeToggle } from "@/components/ThemeToggle";
import { HeroScreen } from "@/components/landing/HeroScreen";
import { PhoneFrame, BrowserFrame, Shot } from "@/components/landing/Frames";

export const metadata = {
  title: "Rachar · Contas à Moda do Porto",
  description:
    "Divide as contas da casa, importa os extratos do banco, percebe para onde vai o dinheiro e acompanha o património no mesmo sítio. Sem anúncios.",
  alternates: { canonical: "/" },
};

/**
 * Os dados estruturados que os motores de busca (e os LLMs) leem para saber o
 * que isto É, sem adivinhar a partir do texto. Só factos que a própria landing
 * já afirma — nada de avaliações inventadas nem números que não existem.
 */
const DADOS_ESTRUTURADOS = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Rachar",
  url: "https://rachar.pt",
  applicationCategory: "FinanceApplication",
  operatingSystem: "Web",
  inLanguage: "pt-PT",
  description:
    "App para dividir despesas partilhadas, importar extratos bancários, acompanhar património e investimentos, e planear a independência financeira.",
  offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
};

export default function LandingPage() {
  return (
    <div data-landing className="relative">
      {/*
        Rede de segurança: o estado de partida da revelação é invisível. Sem
        JavaScript, sem isto, a página ficava em branco.

        Vai por `dangerouslySetInnerHTML` e sem `>` no seletor de propósito: o
        React escapa o texto dos filhos, dentro de <style> o browser não
        desfaz o escape, e um seletor inválido faz cair a REGRA TODA, incluindo
        a parte que estava boa. Foi exatamente o que aconteceu à primeira.
      */}
      <noscript>
        <style
          dangerouslySetInnerHTML={{
            __html:
              "[data-reveal],[data-reveal-group] *,.track{opacity:1 !important;transform:none !important}",
          }}
        />
      </noscript>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(DADOS_ESTRUTURADOS) }}
      />
      <ScrollState />
      <SiteHeader />
      <main>
        <Hero />
        <OQueFaz />
        <Privacidade />
        <Contacto />
      </main>
      <SiteFooter />
    </div>
  );
}

function SiteHeader() {
  return (
    <header data-sticky className="sticky top-0 z-20">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
        <span className="flex items-center gap-2">
          <BrandMark />
          <span className="font-display text-[0.9375rem] font-semibold tracking-tight">Rachar</span>
          <span className="hidden text-[0.8125rem] text-fg-faint sm:inline">
            Contas à moda do Porto
          </span>
        </span>
        <div className="flex items-center gap-2">
          <a href="#o-que-faz" className="btn-ghost hidden sm:inline-flex">O que faz</a>
          <a href="#contacto" className="btn-ghost hidden sm:inline-flex">Pedir acesso</a>
          {/*
            O mesmo botão da app, e a mesma preferência guardada: quem escolher
            o tema de dia aqui entra na app já com ele.
          */}
          <ThemeToggle />
          <Link href="/login" className="btn-secondary">Entrar</Link>
        </div>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section className="mx-auto max-w-6xl px-6 pb-16 pt-8 sm:pt-16 lg:pb-24">
      <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-8">
        <div>
          <h1 className="max-w-2xl animate-fade-up font-display text-4xl font-semibold leading-[1.02] tracking-tightest text-balance sm:text-6xl">
            Divide as contas da casa e sabe para onde vai o dinheiro.
          </h1>
          <p
            className="mt-5 max-w-xl animate-fade-up text-lg leading-relaxed text-fg-muted text-pretty"
            style={{ animationDelay: "60ms" }}
          >
            Carregas o extrato do banco, dizes o que é partilhado e a app mostra
            quem deve a quem. O património fica no mesmo sítio.
          </p>
          <div
            className="mt-7 flex animate-fade-up flex-wrap gap-3"
            style={{ animationDelay: "120ms" }}
          >
            <a href="#contacto" className="btn-marca px-6 py-3 text-base">Pedir acesso</a>
            <Link href="/login" className="btn-secondary px-6 py-3 text-base">Já tenho conta</Link>
          </div>
          <p className="mt-5 text-sm text-fg-faint">
            Entra-se por convite. Sem anúncios. No telemóvel e no computador.
          </p>
        </div>

        {/* O produto a funcionar, ao lado da promessa. */}
        <div
          className="relative mx-auto w-full max-w-sm animate-fade-up lg:max-w-none"
          style={{ animationDelay: "220ms" }}
        >
          <Arcos />
          <div className="brilho peca-telemovel relative isolate mx-auto w-full">
            <PhoneFrame>
              <HeroScreen />
            </PhoneFrame>
          </div>
          <p className="mt-4 text-center text-[0.8125rem] leading-relaxed text-fg-faint">
            Experimenta: carrega em <span className="text-fg-muted">Meias</span> ou{" "}
            <span className="text-fg-muted">60/40</span>.
          </p>
        </div>
      </div>
    </section>
  );
}

/**
 * Arcos concêntricos por trás do aparelho, puramente decorativos.
 *
 * **No azul da marca e não no cinzento do texto.** Em cinzento eram uma textura
 * anónima: podiam estar em qualquer página de qualquer produto. O azul dos
 * azulejos é a única cor que esta página tem, e usá-la aqui liga o fundo ao
 * botão, ao halo e aos números destacados em vez de a deixar sozinha no canto.
 *
 * A opacidade sobe com a mudança porque o azul-tinta tem menos contraste contra
 * o papel do que o preto: com os 0,1 de antes, em azul, não se via nada.
 */
function Arcos() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 400 400"
      className="pointer-events-none absolute left-1/2 top-1/2 -z-10 h-auto w-[150%] -translate-x-1/2 -translate-y-1/2 text-marca-tinta"
    >
      {[120, 165, 200].map((r, i) => (
        <circle
          key={r}
          cx="200"
          cy="200"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth="0.75"
          opacity={0.3 - i * 0.07}
        />
      ))}
    </svg>
  );
}

/**
 * A mesma conta dividida das quatro maneiras que a app sabe.
 *
 * Com números e não com uma lista de nomes: "quotas" não diz nada a quem nunca
 * as usou, e "2 partes contra 1" diz.
 */
const DIVISOES: { nome: string; como: string; partes: [string, string] }[] = [
  { nome: "Meias", como: "metade para cada", partes: ["30 €", "30 €"] },
  { nome: "Percentagem", como: "60% e 40%", partes: ["36 €", "24 €"] },
  { nome: "Valor fixo", como: "um paga 20 €, o outro o resto", partes: ["20 €", "40 €"] },
  { nome: "Quotas", como: "2 partes contra 1", partes: ["40 €", "20 €"] },
];

function ExemploDeDivisao() {
  return (
    <figure className="surface mx-auto w-full max-w-lg p-5 sm:p-7">
      <figcaption className="text-[0.9375rem] font-medium">
        Um jantar de <span className="font-mono tnum">60 €</span> para duas pessoas
      </figcaption>
      <ul className="mt-3 divide-y divide-hair2">
        {DIVISOES.map((d) => (
          <li key={d.nome} className="flex items-center justify-between gap-4 py-3">
            <div className="min-w-0">
              <p className="text-[0.9375rem] font-medium">{d.nome}</p>
              <p className="text-[0.8125rem] text-fg-muted">{d.como}</p>
            </div>
            <p className="shrink-0 font-mono text-sm tnum">
              {d.partes[0]} <span className="text-fg-faint">+</span> {d.partes[1]}
            </p>
          </li>
        ))}
      </ul>
    </figure>
  );
}

/**
 * Os textos alternativos dizem o que se vê, sem números: os das capturas mudam
 * cada vez que elas se voltam a tirar, e estes ficavam a mentir.
 */
const BLOCOS: {
  titulo: string;
  texto: string;
  captura?: { nome: string; alt: string; url: string };
}[] = [
  {
    titulo: "Dividir à vossa maneira",
    texto:
      "Cada despesa pode ter a sua divisão, seja quem for que pagou. O saldo diz quem deve a quem e abre até às despesas que o explicam.",
  },
  {
    titulo: "Importar em vez de escrever",
    texto:
      "Excel ou CSV do banco, PDF do cartão de crédito ou o ficheiro da corretora. A app sugere a categoria, avisa do que já lá está e não grava nada antes de confirmares.",
    captura: {
      nome: "importar",
      url: "rachar.pt/importar",
      alt: "Pré-visualização de um extrato importado: os movimentos do banco, cada um com a categoria já sugerida, por confirmar antes de entrar nas contas.",
    },
  },
  {
    titulo: "Perceber os gastos",
    texto:
      "Por mês, por categoria e por sítio onde se gastou. Um mês a meio compara-se com os mesmos dias do anterior, e não com o mês inteiro.",
    captura: {
      nome: "analise",
      url: "rachar.pt/relatorios",
      alt: "Relatório mensal: um gráfico de barras com a despesa dos últimos doze meses e a comparação do mês em curso com o anterior.",
    },
  },
  {
    titulo: "Ver o património todo",
    texto:
      "Contas, casa, investimentos e dívidas somados num número. Vês quanto rendeu a carteira e em quantos anos podes deixar de depender do salário.",
    captura: {
      nome: "carteira",
      url: "rachar.pt/patrimonio/ativos",
      alt: "Rentabilidade da carteira: quanto foi investido, quanto vale hoje, a taxa anual e a comparação com dois índices de bolsa.",
    },
  },
];

function Captura({ nome, url, alt }: { nome: string; url: string; alt: string }) {
  return (
    <>
      <div className="md:hidden">
        <PhoneFrame className="peca-telemovel-cena mx-auto">
          <Shot base={`/landing/${nome}-mobile`} alt={alt} width={780} height={1688} />
        </PhoneFrame>
      </div>
      <BrowserFrame
        url={url}
        href="#contacto"
        accao="Pedir acesso"
        className="peca-browser mx-auto hidden md:block"
      >
        <Shot base={`/landing/${nome}-desktop`} alt={alt} width={1480} height={924} />
      </BrowserFrame>
    </>
  );
}

function OQueFaz() {
  return (
    <section
      id="o-que-faz"
      aria-labelledby="o-que-faz-titulo"
      className="mx-auto max-w-6xl scroll-mt-20 px-6 py-12 sm:py-16"
    >
      <h2
        id="o-que-faz-titulo"
        className="font-display text-3xl font-semibold tracking-tight text-balance sm:text-4xl"
      >
        O que faz
      </h2>
      <div className="mt-10 space-y-16 lg:space-y-20">
        {BLOCOS.map((b, i) => (
          <Reveal key={b.titulo} className="grid items-center gap-7 lg:grid-cols-12 lg:gap-12">
            <div className={`lg:col-span-5 ${i % 2 ? "lg:order-2" : ""}`}>
              <h3 className="font-display text-2xl font-semibold tracking-tight text-balance">
                {b.titulo}
              </h3>
              <p className="mt-3 max-w-xl leading-relaxed text-fg-muted text-pretty">{b.texto}</p>
            </div>
            <div className="lg:col-span-7">
              {b.captura ? <Captura {...b.captura} /> : <ExemploDeDivisao />}
            </div>
          </Reveal>
        ))}
      </div>
      <p className="mt-10 text-center text-[0.8125rem] text-fg-faint">
        As imagens usam dados de exemplo.
      </p>
    </section>
  );
}

const PROMESSAS: [string, string][] = [
  ["Cada ambiente é separado", "A casa, a família ou só tu. Cada um com as suas pessoas, e ninguém de fora vê o que lá está."],
  ["Sem anúncios nem venda de dados", "O que registas serve para te mostrar as tuas contas, e mais nada."],
  ["Os dados são teus", "Exportas tudo quando quiseres. Um limite do plano nunca apaga o que já registaste."],
];

function Privacidade() {
  return (
    <section
      aria-labelledby="privacidade-titulo"
      className="mx-auto max-w-6xl px-6 py-12 sm:py-16"
    >
      <h2
        id="privacidade-titulo"
        className="font-display text-3xl font-semibold tracking-tight text-balance sm:text-4xl"
      >
        O que é vosso fica convosco
      </h2>
      <dl className="mt-8 grid gap-6 sm:grid-cols-3 sm:gap-10">
        {PROMESSAS.map(([t, d]) => (
          <div key={t}>
            <dt className="font-medium">{t}</dt>
            <dd className="mt-1.5 text-[0.9375rem] leading-relaxed text-fg-muted text-pretty">{d}</dd>
          </div>
        ))}
      </dl>
      <Link
        href="/privacidade"
        className="mt-5 inline-flex min-h-10 items-center text-sm text-marca-tinta underline-offset-4 hover:underline"
      >
        Ler a política de privacidade
      </Link>
    </section>
  );
}

function Contacto() {
  return (
    <section
      id="contacto"
      aria-labelledby="contacto-titulo"
      className="mx-auto max-w-xl scroll-mt-20 px-6 pb-16 pt-12 sm:pt-16"
    >
      <h2
        id="contacto-titulo"
        className="font-display text-3xl font-semibold tracking-tight text-balance sm:text-4xl"
      >
        Pedir acesso
      </h2>
      <p className="mt-3 leading-relaxed text-fg-muted text-pretty">
        Abrimos poucas contas de cada vez. Deixa o teu email e recebes o convite
        quando houver vaga.
      </p>
      <div className="mt-6">
        <FilaDeEspera source="landing" />
      </div>

      {/* A fila é para convidar por ordem; isto é conversa. Fica recolhido para
          a página ter uma ação só no fim. */}
      <details className="group mt-8 border-t border-hair2 pt-2">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-[0.9375rem] font-medium [&::-webkit-details-marker]:hidden">
          Tens uma pergunta? Escreve-nos
          <Icone nome="baixo" tamanho={18} className="shrink-0 text-fg-muted transition-transform group-open:rotate-180" />
        </summary>
        <div className="pb-2 pt-3">
          <ContactForm />
        </div>
      </details>
    </section>
  );
}

function SiteFooter() {
  return (
    <footer className="mx-auto flex max-w-6xl flex-col gap-3 px-6 pb-12 pt-6 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <span className="flex items-center gap-2">
          <BrandMark className="h-4 w-4" />
          <span className="font-display text-sm font-semibold tracking-tight">Rachar</span>
          <span className="text-[0.8125rem] text-fg-faint">Feito no Porto</span>
        </span>
        <Empresa className="mt-2" />
      </div>
      {/* A Google exige estas duas páginas acessíveis sem sessão para
          aprovar o ecrã de consentimento do SSO. */}
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.8125rem] text-fg-faint">
        <Link href="/privacidade" className="inline-flex min-h-10 items-center hover:text-fg-muted">Privacidade</Link>
        <Link href="/termos" className="inline-flex min-h-10 items-center hover:text-fg-muted">Termos</Link>
        <a href="mailto:ola@rachar.pt" className="inline-flex min-h-10 items-center hover:text-fg-muted">ola@rachar.pt</a>
      </p>
    </footer>
  );
}
