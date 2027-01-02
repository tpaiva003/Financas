import Link from "next/link";
import { isAdmin } from "@/lib/users";
import { getSpaceContext } from "@/lib/space";
import { getRepository } from "@/lib/data";
import { AppNav } from "@/components/AppNav";
import { SpaceSwitcher } from "@/components/SpaceSwitcher";
import { BarraLateral } from "@/components/BarraLateral";
import { BotaoConversa } from "@/components/BotaoConversa";
import { Procura } from "@/components/Procura";
import { Icone } from "@/components/ui/Icones";
import { PrivacyToggle } from "@/components/PrivacyToggle";
import { SectionNav } from "@/components/SectionNav";
import { BrandMark } from "@/components/BrandMark";
import { QuickAdd } from "@/components/QuickAdd";
import { BottomLink } from "@/components/BottomLink";
import { PageTransition } from "@/components/PageTransition";
import { ScrollState } from "@/components/ScrollState";
import { ChatDock } from "@/components/ChatDock";
import { AvisoCongelado } from "@/components/AvisoCongelado";
import { conversaAvailable } from "@/lib/services/ia-disponivel";

/**
 * Nada daqui para dentro entra num motor de busca. O middleware já manda um
 * anónimo (crawler incluído) para o /login, mas o `noindex` é a instrução
 * explícita — e é AQUI que ele vive desde que saiu do layout de raiz, onde
 * escondia também a landing.
 */
export const metadata = {
  robots: { index: false, follow: false },
};

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getSpaceContext();
  const user = ctx.user;
  const admin = isAdmin(user.id);
  const isSubmitter = ctx.viewerRole === "submitter";
  const repo = getRepository();
  const [unreadMessages, pendingApprovals] = await Promise.all([
    admin ? repo.countUnreadContactMessages() : 0,
    isSubmitter ? 0 : repo.countPendingApprovals(ctx.space.id),
  ]);

  const temConversa = !isSubmitter && conversaAvailable();
  const ambientes = ctx.spaces.map((s) => ({ id: s.id, name: s.name }));
  const seletor = ctx.space ? (
    <SpaceSwitcher spaces={ambientes} currentId={ctx.space.id} currentName={ctx.space.name} />
  ) : null;

  return (
    <div data-app className="min-h-[100svh]">
      <ScrollState />
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-marca focus:px-4 focus:py-2 focus:text-white"
      >
        Saltar para o conteúdo
      </a>

      {/* No computador, a navegação vive toda aqui e o cabeçalho sai. */}
      <BarraLateral
        seletor={seletor}
        userName={user.name}
        isAdmin={admin}
        isSubmitter={isSubmitter}
        unreadMessages={unreadMessages}
        pendingApprovals={pendingApprovals}
        temConversa={temConversa}
      />

      {/*
        Sem borda: o cabeçalho ganha fundo e sombra quando a página sai do
        topo, e no topo não há linha nenhuma a cortar o ecrã ao meio.
      */}
      <header data-sticky className="cabecalho-app sticky z-20 lg:hidden">
        {/*
          Com a letra muito aumentada isto não cabe numa linha, e os botões
          ficavam por cima do nome. Aí (`apertado:`) o ambiente desce para uma
          linha dele. O `contents` é o que lhe permite sair do grupo da marca.
        */}
        <div className="mede-pagina mx-auto max-w-3xl px-5 py-3">
        <div className="flex items-center justify-between gap-2 apertado:flex-wrap">
          {/*
            `min-w-0` para o nome do ambiente poder encolher.

            Sem ele, o `truncate` do nome nunca chega a acontecer: um filho de
            flex não encolhe abaixo do seu conteúdo a menos que se lho permita,
            e o cabeçalho ia crescendo até empurrar a página para fora do ecrã.
            Bastava um ambiente com nome comprido, ou a letra do sistema
            aumentada — o Android escala o tipo de letra e a largura máxima do
            nome está em `rem`.
          */}
          <div className="flex min-w-0 items-center gap-3 apertado:contents">
            <Link
              href="/dashboard"
              className="flex items-center gap-[min(0.5rem,8px)] font-display text-[0.9375rem] font-semibold tracking-tight"
            >
              <BrandMark />
              <span className="max-[359px]:sr-only">Rachar</span>
            </Link>
            {seletor}
          </div>
          {/* Os botões não encolhem: o que dá lugar é o nome do ambiente. */}
          <div className="flex shrink-0 items-center gap-[min(0.5rem,8px)]">
            {temConversa ? <BotaoConversa /> : null}
            <PrivacyToggle />
            <AppNav
              userName={user.name}
              isAdmin={admin}
              isSubmitter={isSubmitter}
              unreadMessages={unreadMessages}
              pendingApprovals={pendingApprovals}
            />
          </div>
        </div>
        </div>
      </header>

      <div className="lg:pl-60">
        {/*
          Até 1120 px no computador. Quem precisa de duas colunas usa
          `.duas-colunas`; quem é um formulário ou texto corrido usa `.estreito`.
        */}
        <main
          id="conteudo"
          tabIndex={-1}
          className="mede-pagina mx-auto max-w-3xl px-5 pb-32 pt-4 outline-none lg:pb-14 lg:max-w-[74rem] lg:px-8 lg:pt-9"
        >
          {/* Páginas da secção atual. No computador estão na barra lateral. */}
          <div className="mb-5 empty:hidden lg:hidden">
            {/* Quem só submete tem uma página só; o resto mandava-o de volta. */}
            {isSubmitter ? null : <SectionNav />}
          </div>
          {/* Antes do conteúdo, e não depois de se tentar gravar alguma coisa:
              descobrir que está congelado por causa de um erro é descobrir tarde. */}
          {ctx.congelado ? <AvisoCongelado podeReativar={!isSubmitter} /> : null}
          {/* Anima a cada mudança de rota, e não só ao carregar a app. */}
          <PageTransition>{children}</PageTransition>
        </main>
      </div>

      {isSubmitter ? null : <Procura isAdmin={admin} />}

      {/*
        No layout de propósito: o layout não é remontado ao mudar de rota, e é
        isso que faz a conversa sobreviver à navegação. Numa página, cada clique
        no menu apagava tudo.

        Os submitters não entram: só submetem despesas e não veem o património
        nem o saldo, que é metade do que o resumo leva.
      */}
      {temConversa ? <ChatDock /> : null}

      {/* Navegação inferior (telemóvel e tablet). Sombra a subir, em vez de uma borda. */}
      <nav aria-label="Secções" data-sticky className="fixed inset-x-0 bottom-0 z-20 bg-bg/90 pb-safe backdrop-blur-xl lg:hidden">
        <div className="mx-auto flex max-w-3xl items-stretch justify-around px-1">
          {isSubmitter ? (
            <>
              <BottomLink href="/despesas" label="Despesas" icon={<Icone nome="movimentos" />} />
              <QuickAdd />
            </>
          ) : (
            <>
              {/*
                As mesmas quatro secções da barra lateral, e mais nenhuma: se
                aqui aparecer uma quinta, há dois mapas da mesma app. O "+" no
                meio não é uma secção, é o gesto que se faz mais vezes.
              */}
              <BottomLink href="/dashboard" label="Saldo" icon={<Icone nome="saldo" />} />
              <BottomLink href="/despesas" label="Movimentos" icon={<Icone nome="movimentos" />} />
              <QuickAdd />
              <BottomLink href="/relatorios" label="Análise" icon={<Icone nome="analise" />} />
              <BottomLink href="/patrimonio" label="Património" icon={<Icone nome="patrimonio" />} />
            </>
          )}
        </div>
      </nav>
    </div>
  );
}
