import Link from "next/link";
import { isAdmin } from "@/lib/users";
import { getSpaceContext } from "@/lib/space";
import { getRepository } from "@/lib/data";
import { AppNav } from "@/components/AppNav";
import { SpaceSwitcher } from "@/components/SpaceSwitcher";
import { ThemeToggle } from "@/components/ThemeToggle";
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

  return (
    <div data-app className="min-h-[100svh]">
      <ScrollState />
      {/*
        Sem borda: o cabeçalho ganha fundo e sombra quando a página sai do
        topo, e no topo não há linha nenhuma a cortar o ecrã ao meio.
      */}
      <header data-sticky className="cabecalho-app sticky z-20">
        {/*
          Com a letra muito aumentada isto não cabe numa linha, e os botões
          ficavam por cima do nome. Aí (`apertado:`) o ambiente desce para uma
          linha dele. O `contents` é o que lhe permite sair do grupo da marca.
        */}
        <div className="mede-pagina mx-auto max-w-3xl px-5 py-4">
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
              Rachar
            </Link>
            {ctx.space ? (
              <SpaceSwitcher
                spaces={ctx.spaces.map((s) => ({ id: s.id, name: s.name }))}
                currentId={ctx.space.id}
                currentName={ctx.space.name}
              />
            ) : null}
          </div>
          {/* Os botões não encolhem: o que dá lugar é o nome do ambiente. */}
          <div className="flex shrink-0 items-center gap-[min(0.5rem,8px)]">
            {/* Ao lado do tema: as duas são preferências do aparelho, e é
                aqui que se procura "como é que isto se mostra". */}
            <PrivacyToggle />
            <ThemeToggle />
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

      <main className="mede-pagina mx-auto max-w-3xl px-5 pb-32 pt-7 sm:pb-14">
        {/* Páginas da secção atual (ex.: Lista, Importar, Recorrentes). */}
        <div className="mb-6 empty:hidden">
          <SectionNav />
        </div>
        {/* Antes do conteúdo, e não depois de se tentar gravar alguma coisa:
            descobrir que está congelado por causa de um erro é descobrir tarde. */}
        {ctx.congelado ? <AvisoCongelado podeReativar={!isSubmitter} /> : null}
        {/* Anima a cada mudança de rota, e não só ao carregar a app. */}
        <PageTransition>{children}</PageTransition>
      </main>

      <aside aria-label="Atalhos">
      <QuickAdd />

      {/*
        No layout de propósito: o layout não é remontado ao mudar de rota, e é
        isso que faz a conversa sobreviver à navegação. Numa página, cada clique
        no menu apagava tudo.

        Os submitters não entram: só submetem despesas e não veem o património
        nem o saldo, que é metade do que o resumo leva.
      */}
      {!isSubmitter && conversaAvailable() ? <ChatDock /> : null}
      </aside>

      {/* Navegação inferior (mobile). Sombra a subir, em vez de uma borda. */}
      <nav aria-label="Secções" data-sticky className="fixed inset-x-0 bottom-0 z-20 bg-bg/80 pb-safe backdrop-blur-xl sm:hidden">
        <div className="mx-auto flex max-w-3xl items-stretch justify-around">
          {isSubmitter ? (
            <BottomLink href="/despesas" label="Despesas" icon={<IconList />} />
          ) : (
            <>
              {/*
                As mesmas quatro secções do topo, e agora é verdade.
                O comentário já dizia isto quando havia aqui um quinto botão
                ("Acertos") que no computador estava escondido dentro do menu
                "Mais": quem usava os dois aparelhos aprendia dois mapas da
                mesma app. Os acertos passaram a viver dentro do Saldo, que é
                onde a pergunta nasce, e esta barra voltou a ser o espelho do
                topo. Se aqui aparecer um quinto botão, há um mapa a mais.
              */}
              <BottomLink href="/dashboard" label="Saldo" icon={<IconBalance />} />
              <BottomLink href="/despesas" label="Movimentos" icon={<IconList />} />
              <BottomLink href="/relatorios" label="Análise" icon={<IconChart />} />
              <BottomLink href="/patrimonio" label="Património" icon={<IconWallet />} />
            </>
          )}
        </div>
      </nav>
    </div>
  );
}

function IconBalance() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <path d="M12 3v18M5 7l7-3 7 3M5 7l-2 5a3 3 0 0 0 6 0L7 7M19 7l-2 5a3 3 0 0 0 6 0l-2-5" />
    </svg>
  );
}
function IconList() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
    </svg>
  );
}
function IconRepeat() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <path d="M17 2l4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v2a4 4 0 0 1-4 4H3" />
    </svg>
  );
}
function IconWallet() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <path d="M3 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v1M3 7v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3M21 14h-4a2 2 0 0 1 0-4h4z" />
    </svg>
  );
}
function IconChart() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <path d="M3 3v18h18M8 16v-5M13 16V7M18 16v-8" />
    </svg>
  );
}
