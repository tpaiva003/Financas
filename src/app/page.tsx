import Link from "next/link";
import { FREE_LIMITS } from "@/lib/domain/limits";
import { ContactForm } from "@/components/ContactForm";
import { FilaDeEspera } from "@/components/FilaDeEspera";
import { BrandMark } from "@/components/BrandMark";
import { Reveal } from "@/components/landing/Reveal";
import { ScrollState } from "@/components/ScrollState";
import { ThemeToggle } from "@/components/ThemeToggle";
import { HeroScreen } from "@/components/landing/HeroScreen";
import { PhoneFrame, BrowserFrame, Shot } from "@/components/landing/Frames";

export const metadata = {
  title: "Rachar · Contas à Moda do Porto",
  description:
    "Rachar divide as contas da casa e não pára aí: importa os extratos, mostra para onde vai o dinheiro, soma o que tens menos o que deves e diz-te em que ano trabalhar passa a ser opcional. Privado, sem anúncios, nascido no Porto.",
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
      <Hero />
      <Problema />
      <OQueSeOuve />
      <OQueFaz />
      <ProvaImportar />
      <Investimentos />
      <PorqueEsta />
      <ProvaAnalise />
      <ComoFunciona />
      <Confianca />
      <Planos />
      <Perguntas />
      <Acesso />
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
          <span className="font-display text-[15px] font-semibold tracking-tight">Rachar</span>
          <span className="hidden font-mono text-[10px] uppercase tracking-[0.14em] text-fg-faint sm:inline">
            Contas à moda do Porto
          </span>
        </span>
        <div className="flex items-center gap-2">
          <a href="#o-que-faz" className="btn-ghost hidden sm:inline-flex">O que faz</a>
          <a href="#planos" className="btn-ghost hidden sm:inline-flex">Quanto custa</a>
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

/** Uma palavra por área da app. Serve de índice do que vem a seguir. */
const AREAS = [
  "Dividir",
  "Importar",
  "Rendimentos",
  "Análise",
  "Património",
  "Investimentos",
  "FIRE",
];

function Hero() {
  return (
    <section className="mx-auto max-w-6xl px-6 pb-20 pt-14 sm:pt-20 lg:pb-28">
      {/*
        No telemóvel, a ordem não é a do computador.
        ───────────────────────────────────────────
        Medido: o telemóvel do herói — que é a melhor prova que esta página tem,
        porque se carrega nele e o saldo muda — começava aos 945 px, e a dobra
        de um telemóvel está aos 844. Ficava 101 px abaixo, invisível. Acima da
        dobra só havia título, um parágrafo de 49 palavras em sete linhas, dois
        botões e sete pastilhas: a promessa toda, e nenhuma prova.

        Agora as pastilhas e a linha de rodapé descem (`order-last`) e a peça
        sobe para logo a seguir à ação. No computador, onde há duas colunas, a
        ordem é a de sempre e nada disto pega.
      */}
      {/*
        Três peças, e a grelha é que decide a ordem.
        No telemóvel empilham-se pela ordem do HTML — promessa, ação, produto,
        e só depois o resto. No computador, a coluna da esquerda volta a ser
        uma só: a primeira peça em cima, a terceira por baixo, e o telemóvel ao
        lado a ocupar as duas linhas. `gap-y-0` no `lg` devolve o espaçamento
        às margens de sempre, senão a grelha metia 2,5 rem entre as duas metades
        da coluna esquerda.
      */}
      <div className="grid items-center gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-x-8 lg:gap-y-0">
        <div className="lg:col-start-1 lg:row-start-1">
          {/*
            O sobretítulo passa a dizer o que isto É.
            O "Contas à moda do Porto" continua no cabeçalho, dois centímetros
            acima: repeti-lo aqui gastava a primeira linha da página a dizer
            duas vezes a mesma coisa, e quem chega de fora continuava sem saber
            que isto é uma app de contas partilhadas.
          */}
          <p className="eyebrow animate-fade-in">App de contas partilhadas e património</p>
          <h1 className="mt-5 max-w-2xl animate-fade-up font-display text-5xl font-semibold leading-[0.98] tracking-tightest text-balance sm:text-6xl">
            As contas da casa,
            <br />
            <span className="text-fg-muted">e o que vem a seguir.</span>
          </h1>
          {/*
            Uma linha, e não um parágrafo. As 49 palavras que aqui estavam
            diziam a app inteira antes de se ver um único ecrã dela — e o resto
            da página existe precisamente para as dizer com provas ao lado.
          */}
          <p
            className="mt-6 max-w-lg animate-fade-up text-lg leading-relaxed text-fg-muted text-pretty"
            style={{ animationDelay: "60ms" }}
          >
            Divide as contas da casa, traz o extrato do banco e soma tudo o que
            tens menos o que deves. No mesmo sítio.
          </p>
          {/*
            Uma ação principal, e a segunda em texto.
            Eram dois botões da mesma largura, e no telemóvel liam-se como duas
            escolhas iguais — duas ações a competir dividem a resposta às duas.
            E a principal dizia "quero saber mais", prometia informação e
            entregava um formulário de contacto a catorze ecrãs de distância.
            Agora leva à porta: o sítio onde se pede uma conta.
          */}
          <div
            className="mt-9 flex animate-fade-up flex-col items-start gap-4"
            style={{ animationDelay: "120ms" }}
          >
            <a href="#acesso" className="btn-marca px-6 py-3 text-base">Pedir uma conta</a>
            <Link
              href="/login"
              className="text-sm text-fg-muted underline-offset-4 hover:text-fg hover:underline"
            >
              Já tenho acesso
            </Link>
          </div>

        </div>

        {/* O produto a funcionar, ao lado da promessa — e, no telemóvel, logo a
            seguir a ela, que é o ponto de toda esta arrumação. */}
        <div
          className="relative mx-auto w-full max-w-sm animate-fade-up lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:max-w-none"
          style={{ animationDelay: "220ms" }}
        >
          {/*
            Arcos por trás do aparelho. Não querem dizer nada: servem para o
            telemóvel deixar de estar sozinho no meio do vazio, e para o olho
            ter para onde ir a seguir ao ecrã.
          */}
          <Arcos />

          <div className="brilho peca-telemovel relative isolate mx-auto w-full">
            <PhoneFrame>
              <HeroScreen />
            </PhoneFrame>
          </div>

          {/*
            Fichas a sair da moldura, com números do ambiente de exemplo, os
            mesmos das capturas mais abaixo. É o que dá profundidade ao herói:
            sem elas, é um retângulo ao lado de um texto.

            As duas maiores aparecem a partir do `sm`; as duas pequenas só em
            ecrãs largos, onde há coluna que chegue para elas não taparem o
            ecrã do telemóvel.
          */}
          <FichaFlutuante
            className="-left-10 top-[12%] hidden sm:block"
            titulo="Extrato importado"
            valor="7 despesas"
            nota="0 duplicadas"
          />
          <FichaFlutuante
            className="-right-10 bottom-[18%] hidden sm:block"
            destaque
            titulo="Património líquido"
            valor="53 845,10 €"
            nota="casa, carteira e dívidas"
          />
          <FichaFlutuante
            className="-left-12 bottom-[6%] hidden xl:block"
            titulo="Taxa anual"
            valor="+11,1%"
            nota="da carteira, com as datas"
          />
          <FichaFlutuante
            className="-right-12 top-[4%] hidden xl:block"
            titulo="Este mês"
            valor="128,40 €"
            nota="contra 510,15 € em julho"
          />

          <p className="mt-4 text-center text-xs leading-relaxed text-fg-faint">
            Carrega em <span className="text-fg-muted">Meias</span> ou{" "}
            <span className="text-fg-muted">60/40</span>. Quem pagou não muda,
            só muda quanto cada um deve.
          </p>
        </div>

        {/* O índice do que vem a seguir, e de quem somos. Abaixo da dobra no
            telemóvel de propósito: não é isto que faz alguém ficar. */}
        <div className="lg:col-start-1 lg:row-start-2">
          <ul
            className="flex animate-fade-up flex-wrap gap-2 lg:mt-10"
            style={{ animationDelay: "160ms" }}
            aria-label="Áreas da app"
          >
            {AREAS.map((a) => (
              <li key={a} className="chip">{a}</li>
            ))}
          </ul>

          <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.14em] text-fg-faint">
            Nascido no Porto · Privado · Sem anúncios
          </p>
        </div>
      </div>
    </section>
  );
}

/**
 * Ficha que sai da moldura do telemóvel, no herói.
 *
 * Os números são os do ambiente de exemplo, iguais aos das capturas mais
 * abaixo na página. Não são métricas da plataforma nem prova social: são o
 * produto a mostrar-se, e batem certo com o que se vê a seguir.
 */
function FichaFlutuante({
  titulo,
  valor,
  nota,
  destaque = false,
  className = "",
}: {
  titulo: string;
  valor: string;
  nota: string;
  /** Uma ficha, e só uma, leva a cor da marca. Duas já é um sinal a competir. */
  destaque?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`surface absolute z-10 w-36 p-3 backdrop-blur-md ${className}`}
      // O azul da marca, e não o verde: este número não é um saldo a favor de
      // ninguém, é o que a app sabe dizer. O verde aqui prometia uma leitura
      // que o número não tem.
      style={
        destaque
          ? { boxShadow: "var(--shadow-card-hi), 0 0 0 1px rgb(var(--c-marca-tinta) / 0.45)" }
          : undefined
      }
    >
      <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-fg-faint">{titulo}</p>
      <p className={`mt-1 font-mono text-sm tnum ${destaque ? "text-marca-tinta" : "text-fg"}`}>
        {valor}
      </p>
      <p className="mt-0.5 text-[10px] leading-snug text-fg-faint">{nota}</p>
    </div>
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

function Problema() {
  return (
    <section className="mx-auto max-w-2xl px-6 py-24 sm:py-36">
      <Reveal>
        <p className="eyebrow eyebrow-tick">O problema</p>
        <p className="mt-6 font-display text-[1.75rem] font-medium leading-[1.12] tracking-tight text-balance sm:text-[2.5rem]">
          &ldquo;Uma hora ao domingo à noite: abrir o extrato, copiar para a
          folha de cálculo, somar as colunas. No mês seguinte, tudo outra vez do
          zero.&rdquo;
        </p>
        <p className="mt-8 text-[15px] leading-relaxed text-fg-muted text-pretty">
          Não é a matemática que custa, é o trabalho à mão. Copiar movimentos,
          corrigir enganos, lembrar quem pagou o quê, atualizar a folha do
          património noutro sítio qualquer. Acaba-se a passar mais tempo a
          manter as contas do que a olhar para elas.
        </p>
        <p className="mt-4 text-[15px] leading-relaxed text-fg-muted text-pretty">
          E como são ferramentas separadas, nunca batem certo uma com a outra. O
          dinheiro do dia a dia e o dinheiro a longo prazo são o mesmo dinheiro.
          Aqui vivem no mesmo sítio, e mantêm-se quase sozinhos.
        </p>
      </Reveal>
    </section>
  );
}

/**
 * As frases que se ouvem quando a conversa chega ao dinheiro.
 *
 * Não são testemunhos, e a página diz isso por escrito. Um testemunho inventado
 * é mentira, e numa app que trata do dinheiro das pessoas a mentira sai cara.
 * Estas frases não precisam de dono: quem as reconhece, reconhece-as por já as
 * ter dito. Cada uma leva a resposta ao lado, porque identificar-se com um
 * problema sem ver a saída deixa a pessoa pior do que estava.
 *
 * A última é a mais importante. O concorrente desta app não é o Tricount, é
 * adiar.
 */
const OUVE_SE = [
  {
    frase: "Não sei bem para onde é que o meu dinheiro está a ir.",
    resposta:
      "Ao fim do mês, por categoria e por sítio onde se gastou. As dezenas de formas de escrever “Continente” contam como uma só.",
  },
  {
    frase: "Ganho bem, mas ao fim do mês não sobra nada.",
    resposta:
      "Com o que entra e o que sai lado a lado, a taxa de poupança deixa de ser uma sensação e passa a ser um número.",
  },
  {
    frase: "Um de nós paga sempre mais. Nunca sabemos ao certo quanto.",
    resposta:
      "O saldo diz quem deve a quem, e abre-se até à despesa que o explica. Sem ninguém ter de andar a apontar.",
  },
  {
    frase: "Tenho dinheiro em dois bancos, um depósito e uma corretora. Não faço ideia de quanto tenho.",
    resposta: "Tudo somado num sítio só, menos o que se deve. No fim dá um número.",
  },
  {
    frase: "Ando a investir há dois anos e não sei se estou a ganhar ou a perder.",
    resposta:
      "A rentabilidade do teu dinheiro, contando as datas em que ele entrou, e a comparação justa com o índice.",
  },
  {
    frase: "Um dia trato disto.",
    resposta:
      "É esse dia que isto encurta. Carregas o extrato e ficas com meses em ordem numa tarde, não num fim de semana.",
  },
];

/**
 * As frases num anel que roda com o scroll.
 *
 * Em coluna eram uma parede de texto: lia-se as duas primeiras e saltava-se o
 * resto. Aqui ficam dispostas em círculo e é o scroll que traz cada uma à
 * frente, com uma paragem em cada — a rodar sem parar não havia onde pousar os
 * olhos.
 *
 * **O que está escrito no HTML continua a ser a lista.** O efeito é uma camada
 * de CSS por cima com duas formas: o anel, em ecrã largo e com rato, e o
 * baralho de cartas onde o scroll troca as frases no mesmo sítio, com a mesma
 * cadência de paragens. O baralho serve o telemóvel e também os ecrãs largos
 * de toque, porque o anel depende de 3D que alguns browsers de tablet não
 * fazem bem. Ambas exigem suporte a linhas de tempo de scroll e ninguém a
 * pedir menos movimento; fora disso lê-se a lista de sempre. Uma secção onde
 * cinco de seis frases só aparecem se o browser souber animar com o scroll
 * seria uma secção que esconde conteúdo.
 *
 * Por isso a lista **não** leva `Reveal group`: a revelação em cascata mexe no
 * `transform` de cada filho, que é precisamente onde o anel escreve a posição
 * de cada frase no círculo. Ganhava a revelação e o anel ficava achatado.
 */
function OQueSeOuve() {
  // Sem folga em baixo: o palco do anel já tem um terço de ecrã vazio por
  // baixo do cartão — é o espaço por onde as frases rodam — e somar-lhe a
  // margem desta secção mais a da seguinte dava quase meio ecrã de nada entre
  // uma coisa e a outra.
  return (
    <section className="wash relative isolate pt-20 sm:pt-28">
      <div className="anel-cena">
        <div className="anel-palco">
          <div className="mx-auto w-full max-w-4xl px-6">
            <Reveal className="anel-cabeca">
              <p className="eyebrow eyebrow-tick">O que se ouve</p>
              <h2 className="mt-5 max-w-2xl font-display text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
                Se já disseste alguma destas, isto é para ti.
              </h2>
              <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-fg-muted text-pretty">
                Não são testemunhos e não têm dono: são as frases que aparecem
                sempre que a conversa chega ao dinheiro, e que também já
                dissemos.
              </p>
            </Reveal>

            <ul className="anel">
              {OUVE_SE.map((q, i) => (
                <li
                  key={q.frase}
                  className="anel-frase max-w-2xl"
                  style={{ "--i": i } as React.CSSProperties}
                >
                  <p className="anel-frase-texto font-display text-xl font-medium leading-snug tracking-tight text-fg text-balance sm:text-2xl">
                    &ldquo;{q.frase}&rdquo;
                  </p>
                  <p className="mt-2.5 flex gap-3 text-[15px] leading-relaxed text-fg-muted text-pretty">
                    <span aria-hidden className="mt-2.5 h-px w-4 shrink-0 bg-marca-tinta/70" />
                    <span>{q.resposta}</span>
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

const AREAS_DETALHE = [
  {
    k: "Dividir",
    t: "Dividir sem fazer contas",
    d: "Meias, percentagem, valor fixo ou quotas, e por despesa. Quem pagou é independente de como se divide. Tocas no saldo e vês exatamente as despesas que o compõem, até ao cêntimo. Acertas e fica a zero, com histórico.",
    span: "sm:col-span-12 lg:col-span-7",
  },
  {
    k: "Importar",
    t: "Carregas o extrato, ela escreve por ti",
    d: "Excel e CSV do banco, PDF do cartão de crédito e ficheiros de corretora. As colunas são reconhecidas sozinhas, com ajuda de um modelo quando o formato é novo, e cada transação entra uma só vez, mesmo que carregues o mesmo ficheiro duas vezes.",
    span: "sm:col-span-6 lg:col-span-5",
  },
  {
    k: "Rendimentos",
    t: "Metade da história que faltava",
    d: "Não é só para onde o dinheiro vai: é também de onde vem. Salário e trabalhos paralelos de um lado, juros, dividendos e rendas do outro. Daí sai a taxa de poupança e a percentagem das despesas já paga por rendimento passivo.",
    span: "sm:col-span-6 lg:col-span-5",
  },
  {
    k: "Análise",
    t: "O mês comparado com o que é normal",
    d: "Por categoria, por comerciante e por mês. As dezenas de formas de escrever “Continente” contam como uma só. E a meio de agosto compara-se com os primeiros dias de agosto do ano passado, não com o mês inteiro. Senão parece sempre que se gastou pouco.",
    span: "sm:col-span-12 lg:col-span-7",
  },
  {
    k: "Património",
    t: "O que tens menos o que deves",
    d: "Contas, depósitos, imóveis, investimentos e dívidas na mesma conta. Ao crédito à habitação juntas a prestação e a taxa e ficas a saber a data do último pagamento e quanto pagas de juros até lá.",
    span: "sm:col-span-6 lg:col-span-7",
  },
  {
    k: "FIRE",
    t: "O ano em que trabalhar é opcional",
    d: "O gasto anual a dividir pela taxa de levantamento segura dá o número. Com o que poupas por mês e o retorno esperado, sai quantos anos faltam. Em termos reais, já descontada a inflação, e com as regras ajustáveis: a dos 4% é um ponto de partida, não uma lei da física.",
    span: "sm:col-span-6 lg:col-span-5",
  },
];

function OQueFaz() {
  return (
    <section id="o-que-faz" className="mx-auto max-w-6xl px-6 py-20 sm:py-28">
      <Reveal>
        <p className="eyebrow eyebrow-tick">O que faz</p>
        <h2 className="mt-5 max-w-2xl font-display text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Começa por dividir a conta. Acaba por gerir o património.
        </h2>
        <p className="mt-4 max-w-xl text-[15px] text-fg-muted text-pretty">
          Seis áreas, uma app. Cada uma resolve-se sozinha, e todas usam os
          mesmos dados: o que registas no dia a dia é o que alimenta o resto.
        </p>
      </Reveal>

      <Reveal group className="mt-14 grid gap-4 sm:grid-cols-12 sm:gap-5">
        {AREAS_DETALHE.map((c, i) => (
          <article key={c.k} className={`surface surface-lift p-6 sm:p-8 ${c.span}`}>
            <p className="eyebrow">{c.k}</p>
            <p
              className={`mt-3 font-display font-semibold leading-snug tracking-tight ${
                i === 0 ? "text-xl sm:text-2xl" : "text-lg"
              }`}
            >
              {c.t}
            </p>
            <p className="mt-2.5 text-[15px] leading-relaxed text-fg-muted text-pretty">{c.d}</p>
          </article>
        ))}
      </Reveal>
    </section>
  );
}

const ALT_IMPORTAR =
  "Pré-visualização de um extrato importado: sete movimentos do banco, cada um com a categoria já sugerida e marcado como partilhado, por confirmar antes de entrar nas contas.";

function ProvaImportar() {
  return (
    <section className="mx-auto max-w-6xl px-6 py-16 sm:py-24">
      <Reveal className="grid items-center gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-14">
        <div>
          <p className="eyebrow eyebrow-tick">A prova</p>
          <h2 className="mt-5 font-display text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
            Sete linhas de extrato, zero escritas à mão.
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-fg-muted text-pretty">
            O ficheiro chega como o banco o escreve, em maiúsculas e com códigos
            de terminal pelo meio. A app reconhece as colunas, percebe o que é
            cada compra, sugere a categoria e a divisão, e avisa quando uma
            transação já lá está. Confirmas e acabou.
          </p>
          <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.12em] text-fg-faint">
            Nada é gravado antes de confirmares
          </p>
        </div>

        <div className="lg:-mr-6">
          <div className="md:hidden">
            <PhoneFrame className="peca-telemovel-cena mx-auto">
              <Shot
                base="/landing/importar-mobile"
                alt={ALT_IMPORTAR}
                width={780}
                height={1688}
              />
            </PhoneFrame>
          </div>
          <BrowserFrame
            url="rachar.pt/importar"
            href="#acesso"
            accao="Quero isto para os meus extratos"
            className="peca-browser flutua mx-auto hidden md:block"
          >
            <Shot
              base="/landing/importar-desktop"
              alt={ALT_IMPORTAR}
              width={1480}
              height={924}
            />
          </BrowserFrame>
        </div>
      </Reveal>
    </section>
  );
}

const PERGUNTAS = [
  {
    n: "Pergunta 1",
    t: "Quanto rendeu o meu dinheiro?",
    d: "Depende de quando o meteste. Responde-se com a taxa interna de rentabilidade, que conta as datas de cada reforço.",
  },
  {
    n: "Pergunta 2",
    t: "O investimento foi bom?",
    d: "Aqui os reforços são ruído. Responde-se com a rentabilidade ponderada no tempo, que anula o efeito de quando entrou dinheiro.",
  },
  {
    n: "Comparação",
    t: "E se tivesse comprado o índice?",
    d: "As mesmas entradas, nas mesmas datas, aplicadas a um ETF em euros. Comparar com o índice em dólares mede o mercado e o câmbio ao mesmo tempo, e dá a conclusão trocada.",
  },
];

// Sem decimais na taxa de propósito: a TIR depende do dia em que a captura é
// tirada, e um texto alternativo que envelhece a cada `npm run shots` é um
// texto alternativo que ninguém vai manter certo.
const ALT_CARTEIRA =
  "Rentabilidade da carteira: 14 598,96 € investidos valem hoje 15 505,10 €, com uma taxa anual a rondar os 11%, e a comparação a dizer que no S&P 500 teria 270,53 € a mais e no MSCI World 481,59 € a menos.";

function Investimentos() {
  return (
    <section className="wash relative isolate py-20 sm:py-28">
      <div className="mx-auto max-w-4xl px-6">
        <Reveal>
          <p className="eyebrow eyebrow-tick">Investimentos</p>
          <h2 className="mt-5 max-w-2xl font-display text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            A parte que a folha de cálculo nunca fez bem.
          </h2>
          <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-fg-muted text-pretty">
            Carregas o ficheiro da corretora e a posição deixa de ser escrita à
            mão: passa a ser calculada a partir das compras e vendas, com as
            datas e o custo médio ponderado. As cotações vêm sozinhas, e o que
            está em dólares é convertido ao câmbio do dia da operação. Nunca se
            grava um preço sem taxa de câmbio.
          </p>
        </Reveal>

        <Reveal group className="mt-12 grid gap-4 sm:grid-cols-3 sm:gap-5">
          {PERGUNTAS.map((p) => (
            <article key={p.n} className="surface surface-lift p-6">
              <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-fg-faint">
                {p.n}
              </p>
              <p className="mt-3 font-display text-lg font-semibold leading-snug tracking-tight">
                {p.t}
              </p>
              <p className="mt-2.5 text-[15px] leading-relaxed text-fg-muted text-pretty">{p.d}</p>
            </article>
          ))}
        </Reveal>

        <Reveal className="mt-12 lg:-mr-16">
          <div className="md:hidden">
            <PhoneFrame className="peca-telemovel-cena mx-auto">
              <Shot
                base="/landing/carteira-mobile"
                alt={ALT_CARTEIRA}
                width={780}
                height={1688}
              />
            </PhoneFrame>
          </div>
          <BrowserFrame
            url="rachar.pt/patrimonio/ativos"
            href="#acesso"
            accao="Quero ver a minha carteira assim"
            className="peca-browser flutua mx-auto hidden md:block"
          >
            <Shot
              base="/landing/carteira-desktop"
              alt={ALT_CARTEIRA}
              width={1480}
              height={924}
            />
          </BrowserFrame>
        </Reveal>

        <Reveal>
          <p className="mt-10 max-w-2xl text-[15px] leading-relaxed text-fg-muted text-pretty">
            E, para quem escolhe as ações uma a uma, há a avaliação por fluxos de
            caixa descontados: três cenários, valor terminal, margem de segurança
            e ponderação por probabilidade. O que estava numa folha de Excel, com
            os números fixados por testes.
          </p>
        </Reveal>
      </div>
    </section>
  );
}

const VANTAGENS = [
  {
    eles: "Só dividem a meias (50/50).",
    nos: "Divides como quiseres: meias, por percentagem, valor fixo ou por quotas. Por despesa.",
  },
  {
    eles: "Obrigam a reescrever tudo à mão.",
    nos: "Carregas o extrato do banco, o PDF do cartão ou o ficheiro da corretora e a app extrai tudo.",
  },
  {
    eles: "Deixam entrar a mesma despesa duas vezes.",
    nos: "Cada transação entra uma só vez. Zero duplicados, contas de confiança.",
  },
  {
    eles: "Tropeçam nas contas que variam (luz, água, gás).",
    nos: "Recorrentes com valor variável: confirmas o valor real antes de entrar no saldo.",
  },
  {
    eles: "Mostram um saldo que ninguém percebe.",
    nos: "Tocas no saldo e vês exatamente as despesas que o compõem. Sempre explicável.",
  },
  {
    eles: "Acabam no “quem deve a quem”.",
    nos: "Continuam o património, os investimentos, a taxa de poupança e a data da independência financeira.",
  },
  {
    eles: "Servem uma casa só.",
    nos: "Ambientes separados (a casa, a família, os investimentos), cada um com as suas pessoas e permissões.",
  },
  {
    eles: "Vivem de anúncios e dos teus dados.",
    nos: "Privado e encriptado. Sem anúncios, sem vender nada. Exportas tudo quando quiseres.",
  },
];

function PorqueEsta() {
  return (
    <section className="mx-auto max-w-5xl px-6 py-20 sm:py-28">
      <div className="grid gap-12 lg:grid-cols-[20rem_1fr] lg:gap-16">
        <Reveal>
          <div className="lg:sticky lg:top-28">
            <p className="eyebrow eyebrow-tick">Porquê esta</p>
            <h2 className="mt-5 font-display text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
              As apps que toda a gente usa falham sempre nos mesmos sítios.
            </h2>
            {/*
              Direto quanto ao que elas fazem, sem dizer o nome de nenhuma.
              Nomear era pedir um problema de marca por uma frase que não
              acrescenta nada: quem já usou reconhece a lista à segunda linha,
              e quem não usou não fica a saber mais por ler uma marca.
            */}
            <p className="mt-4 text-[15px] text-fg-muted text-pretty">
              Não as nomeamos: quem já dividiu uma conta sabe quais são. A
              lista à direita é o que elas fazem, e o que esta faz em vez
              disso.
            </p>
          </div>
        </Reveal>

        <Reveal group as="ul" className="space-y-8">
          {VANTAGENS.map((v) => (
            <li key={v.nos} className="group flex gap-4">
              <span
                aria-hidden
                className="mt-2.5 h-px w-3 shrink-0 bg-fg-faint/40 transition-all duration-200 group-hover:w-4 group-hover:bg-debt/60"
              />
              <div>
                {/* "Elas" dito uma vez por linha, para as duas frases se
                    lerem como um par e não como um parágrafo de duas alturas. */}
                <p className="text-[13px] leading-relaxed text-fg-faint">
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-fg-faint/70">
                    Elas
                  </span>{" "}
                  {v.eles}
                </p>
                <p className="mt-1 text-[15px] font-medium leading-relaxed text-fg text-pretty">
                  {v.nos}
                </p>
              </div>
            </li>
          ))}
        </Reveal>
      </div>
    </section>
  );
}

const ALT_ANALISE =
  "Relatório mensal: barras dos últimos doze meses de despesa, com agosto ainda a decorrer em 128,40 € contra os 510,15 € de julho e uma média móvel de três meses de 343,32 €.";

function ProvaAnalise() {
  return (
    <section className="mx-auto max-w-6xl px-6 py-20 sm:py-32">
      <Reveal>
        <div className="mx-auto max-w-2xl text-center">
          <p className="eyebrow eyebrow-tick">Ao fim do mês</p>
          <h2 className="mt-5 font-display text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            Onde é que o dinheiro foi parar.
          </h2>
        </div>

        <div className="mx-auto mt-12 max-w-4xl">
          <div className="md:hidden">
            <PhoneFrame className="peca-telemovel-cena mx-auto">
              <Shot
                base="/landing/analise-mobile"
                alt={ALT_ANALISE}
                width={780}
                height={1688}
              />
            </PhoneFrame>
          </div>
          <BrowserFrame
            url="rachar.pt/relatorios"
            href="#acesso"
            accao="Quero ver as minhas contas assim"
            className="peca-browser flutua mx-auto hidden md:block"
          >
            <Shot
              base="/landing/analise-desktop"
              alt={ALT_ANALISE}
              width={1480}
              height={924}
            />
          </BrowserFrame>
        </div>

        <p className="mx-auto mt-6 max-w-xl text-center font-mono text-[11px] uppercase leading-relaxed tracking-[0.12em] text-fg-faint">
          Dados de exemplo, do ambiente de demonstração
        </p>
      </Reveal>
    </section>
  );
}

const PASSOS = [
  { n: "01", t: "Regista", d: "Carrega o extrato ou escreve a despesa num toque. A categoria e a divisão vêm sugeridas." },
  { n: "02", t: "Divide", d: "Meias, percentagem ou valor fixo. Quem pagou é independente de como se divide." },
  { n: "03", t: "Acerta", d: "Vês quem deve a quem, registas o pagamento e o saldo fica a zero." },
  { n: "04", t: "Cresce", d: "Com as despesas e os rendimentos registados, o resto sai de graça: onde vai o dinheiro, quanto tens e quanto falta." },
];

function ComoFunciona() {
  return (
    <section className="wash relative isolate py-20 sm:py-32">
      <div className="mx-auto max-w-6xl px-6">
        <Reveal>
          <p className="eyebrow eyebrow-tick">Como funciona</p>
        </Reveal>

        <Reveal className="relative mt-12">
          {/* O trilho desenha-se de um passo ao outro: mede sequência. */}
          <span
            aria-hidden
            className="track absolute left-[7px] top-2 h-full w-px bg-hair lg:left-0 lg:top-[7px] lg:h-px lg:w-full"
          />
          <ol className="grid gap-10 lg:grid-cols-4 lg:gap-8">
            {PASSOS.map((s) => (
              <li key={s.n} className="relative pl-8 lg:pl-0 lg:pt-8">
                <span
                  aria-hidden
                  className="absolute left-0 top-1.5 h-[15px] w-[15px] rounded-full border border-hair bg-bg lg:top-0"
                />
                <p className="font-mono text-sm text-fg-faint">{s.n}</p>
                <p className="mt-3 font-display text-xl font-semibold">{s.t}</p>
                <p className="mt-2 text-sm leading-relaxed text-fg-muted text-pretty">{s.d}</p>
              </li>
            ))}
          </ol>
        </Reveal>
      </div>
    </section>
  );
}

const A_CAMINHO = [
  "Mais bancos, cartões e corretoras reconhecidos de origem",
  "Adicionar despesas offline, sincroniza depois",
  "Encontrar o símbolo de bolsa a partir do nome da empresa",
  "Entrar com a conta Google ou Microsoft",
  "Lembretes para acertar contas e confirmar recorrentes",
  "Aprender a divisão habitual a partir do histórico",
];

/**
 * A objeção que uma app de dinheiro tem de responder antes de qualquer outra.
 *
 * As garantias estavam na página, mas espalhadas por quatro sítios — uma linha
 * no rodapé do herói, uma célula da tabela de comparação, um cartão no "E
 * ainda", uma palavra no rodapé. Juntas num bloco valem o que valem; soltas,
 * lêem-se como enfeite.
 *
 * E faltava a mais forte de todas, que nem sequer estava escrita: **esta app
 * nunca pede as credenciais do banco**. Quem pede o extrato tem de dizer o que
 * não pede. Cada linha aqui já está na página de privacidade — nenhuma é nova,
 * nenhuma promete mais do que o que lá está assinado.
 */
const CONFIANCA: [string, string][] = [
  [
    "Não ligamos nada ao teu banco",
    "Não há credenciais bancárias, não há acesso à tua conta. És tu que trazes o ficheiro do extrato, quando quiseres.",
  ],
  [
    "Sem anúncios e sem vender nada",
    "Não há publicidade dentro nem fora da app, e os teus dados não são partilhados com ninguém. Não é esse o negócio.",
  ],
  [
    "Os dados saem quando quiseres",
    "Exportação em CSV dentro da app, em Relatórios. Entraste por tua vontade e sais pela mesma porta.",
  ],
  [
    "Guardados na Irlanda",
    "Numa base de dados alojada pela Supabase na Irlanda, com a ligação cifrada. Os recibos ficam em armazenamento privado, só para quem partilha o ambiente.",
  ],
  [
    "Um limite nunca apaga nada",
    "Um tecto impede de criar mais; não faz desaparecer o que já lá está. Dados financeiros de alguém não somem por causa de uma linha de configuração.",
  ],
  [
    "Privado por omissão",
    "Fora desta página, do login e das páginas legais, nada da app é acessível sem sessão. Nem aos motores de busca.",
  ],
];

function Confianca() {
  return (
    <section id="confianca" className="mx-auto max-w-5xl px-6 py-20 sm:py-28">
      <Reveal>
        <p className="eyebrow eyebrow-tick">Confiança</p>
        <h2 className="mt-5 max-w-2xl font-display text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Pedimos-te o extrato. Convém dizer o que não pedimos.
        </h2>
      </Reveal>

      <Reveal group as="ul" className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {CONFIANCA.map(([t, d]) => (
          <li key={t} className="surface surface-lift p-6">
            <p className="font-display text-[15px] font-semibold tracking-tight">{t}</p>
            <p className="mt-2 text-sm leading-relaxed text-fg-muted text-pretty">{d}</p>
          </li>
        ))}
      </Reveal>

      <Reveal>
        <p className="mt-8 text-sm text-fg-muted">
          Está tudo escrito por extenso na{" "}
          <Link href="/privacidade" className="text-fg underline-offset-4 hover:underline">
            página de privacidade
          </Link>
          .
        </p>
      </Reveal>
    </section>
  );
}

/**
 * Os planos, que a página nunca mencionou.
 *
 * Os tectos existem no código (`domain/limits.ts`) desde que o registo abriu, e
 * a página não dizia nenhum: quem quisesse saber o que custa tinha de perguntar
 * por email, e a maior parte das pessoas não pergunta — fecha o separador.
 *
 * **Os números são lidos do `FREE_LIMITS`, não copiados.** Mudar um tecto no
 * domínio muda-o nesta página no mesmo instante; não há como ficarem a dizer
 * coisas diferentes, que é o que acontece sempre que um número de produto é
 * escrito à mão numa página de marketing.
 *
 * Não há preço nenhum escrito porque não há preço nenhum: não existe cobrança
 * na app, e o plano sem tectos abre-se caso a caso. Quando houver, é aqui que
 * entra — e só então.
 */
function Planos() {
  return (
    <section id="planos" className="wash relative isolate py-20 sm:py-28">
      <div className="mx-auto max-w-4xl px-6">
        <Reveal>
          <p className="eyebrow eyebrow-tick">Quanto custa</p>
          <h2 className="mt-5 max-w-2xl font-display text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            Hoje, nada.
          </h2>
          <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-fg-muted text-pretty">
            Não há cobrança nenhuma na app. Há um tecto no plano gratuito, que
            existe para se poder experimentar tudo sem isto virar alojamento de
            dados financeiros de desconhecidos — e que nunca apaga nada.
          </p>
        </Reveal>

        <Reveal group as="div" className="mt-12 grid gap-4 sm:grid-cols-2">
          <div className="surface p-7">
            <p className="eyebrow">Gratuito</p>
            <p className="mt-4 font-display text-4xl font-semibold tracking-tightest">0 €</p>
            <p className="mt-2 text-sm text-fg-muted">Com a app toda lá dentro, e estes tectos:</p>
            <ul className="mt-5 space-y-2 text-sm text-fg-muted">
              {[
                [`${FREE_LIMITS.expenses} despesas`, "por ambiente"],
                [`${FREE_LIMITS.assets} investimentos`, "ações, fundos, cripto"],
                [`${FREE_LIMITS.members} pessoas`, "que é o produto, não uma restrição"],
                [`${FREE_LIMITS.spaces} ambiente`, "uma casa, uma conta partilhada"],
              ].map(([q, n]) => (
                <li key={q} className="flex items-baseline gap-2.5">
                  <span aria-hidden className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-marca-tinta" />
                  <span>
                    <span className="tnum text-fg">{q}</span>
                    <span className="text-fg-faint"> · {n}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="surface p-7">
            <p className="eyebrow">Sem tectos</p>
            <p className="mt-4 font-display text-4xl font-semibold tracking-tightest text-fg-muted">
              Caso a caso
            </p>
            <p className="mt-2 text-sm text-fg-muted">
              Para quem precisa de mais do que isto: mais despesas, mais bens,
              mais gente, mais ambientes.
            </p>
            <p className="mt-5 text-sm leading-relaxed text-fg-muted text-pretty">
              Não há uma página de pagamento porque ainda não há preço. Pede
              acesso e falamos — e enquanto não houver, não há fatura nenhuma a
              aparecer por surpresa.
            </p>
            <a
              href="#acesso"
              className="mt-6 inline-block text-sm text-fg underline-offset-4 hover:underline"
            >
              Pedir uma conta
            </a>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/**
 * As perguntas, nas palavras de quem as faz.
 *
 * Absorve a secção "A caminho", que era uma lista de promessas com secção
 * própria: o que ainda não existe é uma objeção, não um argumento de venda, e
 * vive melhor dentro da última pergunta do que num bloco a seguir às provas.
 *
 * Em `<details>` nativos: abrem sem JavaScript nenhum, o browser trata do
 * teclado e do leitor de ecrã, e o texto das respostas está no HTML desde o
 * primeiro byte — um motor de busca lê-as todas mesmo fechadas.
 */
const FAQ: [string, React.ReactNode][] = [
  [
    "Tenho de ligar a app ao meu banco?",
    <>
      Não, e não há forma de o fazer: a app não pede credenciais bancárias nem
      liga a nenhuma conta. Descarregas o extrato do teu banco — Excel, CSV ou
      o PDF do cartão — e carrega-lo aqui. Quem traz os dados és tu.
    </>,
  ],
  [
    "Funciona com o meu banco?",
    <>
      As colunas são reconhecidas sozinhas na maior parte dos ficheiros, e
      quando o formato é novo ensinas-lho uma vez e fica aprendido para quem
      vier a seguir. Também lê ficheiros de corretoras. Se o teu banco não
      estiver a dar-se bem, diz-nos qual é.
    </>,
  ],
  [
    "E se eu carregar o mesmo extrato duas vezes?",
    <>
      Cada transação entra uma só vez. A deduplicação é por uma chave estável,
      e — o que é mais difícil — dois movimentos parecidos no mesmo dia
      continuam a ser dois. Dois cafés iguais não se colam num só.
    </>,
  ],
  [
    "Dá para usar no telemóvel?",
    <>
      Instala-se no ecrã principal em Android e iOS e comporta-se como uma app,
      com tema claro e escuro. Registar uma despesa partilhada são poucos
      toques.
    </>,
  ],
  [
    "O que acontece quando chego ao tecto do plano gratuito?",
    <>
      Deixas de poder criar mais, e mais nada. O que já lá está não desaparece,
      continua visível e continua a sair em CSV. E avisamos-te antes de
      chegares lá, não depois.
    </>,
  ],
  [
    "Dá para usar com mais do que uma casa, ou com quem só mete despesas?",
    <>
      Dá: tens vários ambientes, cada um com os seus convites e papéis. Quem só
      submete despesas não vê o saldo nem o património, e o que regista fica à
      espera de aprovação.
    </>,
  ],
  [
    "Tenho de me lembrar de importar?",
    <>
      Não. Dizes de quanto em quanto tempo importas cada banco e a app avisa
      quando está na hora, dizendo até que data já foi buscar. As categorias
      aprendem-se por regras tuas, e podes pôr metas mensais por categoria.
    </>,
  ],
  [
    "O que é que ainda não faz?",
    <>
      Tudo o que esta página mostra já funciona hoje. Por fazer, pela ordem em
      que fazem diferença:{" "}
      {A_CAMINHO.map((r, i) => (
        <span key={r}>
          {i > 0 ? "; " : ""}
          <span className="text-fg">{r.toLowerCase()}</span>
        </span>
      ))}
      .
    </>,
  ],
];

function Perguntas() {
  return (
    <section className="mx-auto max-w-3xl px-6 py-20 sm:py-28">
      <Reveal>
        <p className="eyebrow eyebrow-tick">Perguntas</p>
        <h2 className="mt-5 font-display text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          O que toda a gente pergunta primeiro.
        </h2>
      </Reveal>

      <Reveal group as="div" className="mt-10 divide-y divide-hair2 border-y border-hair2">
        {FAQ.map(([q, a]) => (
          <details key={q} className="group py-5">
            <summary className="flex cursor-pointer list-none items-baseline justify-between gap-6 text-[15px] font-medium text-fg marker:hidden">
              {q}
              <span
                aria-hidden
                className="mt-0.5 shrink-0 font-mono text-fg-faint transition-transform duration-200 group-open:rotate-45"
              >
                +
              </span>
            </summary>
            <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-fg-muted text-pretty">
              {a}
            </p>
          </details>
        ))}
      </Reveal>
    </section>
  );
}

function Acesso() {
  return (
    <section id="acesso" className="mx-auto max-w-2xl px-6 pb-24 pt-24 sm:pt-32">
      <Reveal>
        <p className="eyebrow eyebrow-tick">Acesso</p>
        <h2 className="mt-5 font-display text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Queres usar com quem partilhas casa?
        </h2>
        <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-fg-muted text-pretty">
          Abrimos poucas contas por dia, de propósito: é o que nos deixa cuidar
          bem de cada uma. Deixa o teu email e avisamos-te quando for a tua vez.
        </p>
        <div className="mt-8">
          <FilaDeEspera source="landing" />
        </div>
      </Reveal>

      {/*
        O formulário de contacto fica fechado, e é de propósito.
        Dois formulários abertos um por baixo do outro são duas perguntas ao
        mesmo tempo, e a que interessa é a de cima. Fechado, continua a um
        toque de distância para quem quer perguntar em vez de pedir — e devolve
        meio ecrã à última secção da página.
      */}
      <Reveal>
        <details className="group mt-12 border-t border-hair2 pt-8">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-[15px] text-fg-muted marker:hidden hover:text-fg">
            <span
              aria-hidden
              className="font-mono text-fg-faint transition-transform duration-200 group-open:rotate-45"
            >
              +
            </span>
            Prefiro perguntar primeiro
          </summary>
          <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-fg-muted text-pretty">
            Deixa o contacto e uma palavra sobre o que precisas: dividir as
            contas da casa, pôr o património num sítio só, ou as duas coisas.
            Respondemos pessoalmente, sem compromisso.
          </p>
          <div className="mt-6">
            <ContactForm />
          </div>
        </details>
      </Reveal>
    </section>
  );
}

function SiteFooter() {
  return (
    <footer className="mx-auto flex max-w-6xl flex-col gap-3 px-6 pb-12 pt-6 sm:flex-row sm:items-center sm:justify-between">
      <span className="flex items-center gap-2">
        <BrandMark className="h-4 w-4" />
        <span className="font-display text-sm font-semibold tracking-tight">Rachar</span>
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-fg-faint">
          Feito no Porto
        </span>
      </span>
      {/* A Google exige estas duas páginas acessíveis sem sessão para
          aprovar o ecrã de consentimento do SSO. */}
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] uppercase tracking-[0.12em] text-fg-faint">
        <Link href="/privacidade" className="hover:text-fg-muted">Privacidade</Link>
        <Link href="/termos" className="hover:text-fg-muted">Termos</Link>
        <span>Os teus dados são teus</span>
      </p>
    </footer>
  );
}
