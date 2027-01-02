import Link from "next/link";
import { redirect } from "next/navigation";
import { getSpaceContext } from "@/lib/space";
import { getRepository } from "@/lib/data";
import { quantos } from "@/lib/texto";
import { listKnownAccounts } from "@/app/(app)/actions/participantes";
import { CategoriesManager } from "@/components/CategoriesManager";
import { ConvidarPessoa } from "@/components/ConvidarPessoa";
import { MembersManager } from "@/components/MembersManager";
import { RenameSpaceForm } from "@/components/RenameSpaceForm";
import { SpaceOrderManager } from "@/components/SpaceOrderManager";
import { Cabecalho } from "@/components/ui/Cabecalho";
import { Folha } from "@/components/ui/Folha";
import { Icone } from "@/components/ui/Icones";

export const metadata = { title: "Ambiente · Rachar" };
export const dynamic = "force-dynamic";

/** Cada definição é uma linha inteira onde se carrega. */
const LINHA =
  "flex min-h-[3.5rem] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-panel2/50 sm:px-5";

export default async function AmbientePage() {
  const ctx = await getSpaceContext();
  if (ctx.viewerRole === "submitter") redirect("/despesas");
  const [categories, accounts, convites] = await Promise.all([
    getRepository().listCategories(ctx.space.id),
    listKnownAccounts(),
    getRepository().listMemberInvites(ctx.space.id).catch(() => []),
  ]);
  const custom = categories.filter((c) => c.spaceId);
  const defaults = categories.filter((c) => !c.spaceId);
  const convitePorPessoa = Object.fromEntries(convites.map((c) => [c.memberId, c.email]));
  const porAceitar = ctx.members.filter((m) => !m.linkedUserId && convitePorPessoa[m.id]).length;
  // As mesmas condições de /acertos, menos a de haver saldo: lá se diz se há.
  const podePassarSaldo = ctx.fullMembers.length === 2 && ctx.spaces.length > 1;

  return (
    <div className="space-y-6">
      <Cabecalho
        titulo="Ambiente"
        frase={`${quantos(ctx.members.length, "pessoa")} nas contas${
          porAceitar > 0 ? `, ${quantos(porAceitar, "convite")} por aceitar` : ""
        }.`}
        acoes={<ConvidarPessoa />}
      />

      <div className="duas-colunas">
        <section>
          <h2 className="label">Pessoas</h2>
          <MembersManager
            members={ctx.members.map((m) => ({
              id: m.id,
              name: m.name,
              email: m.email,
              linkedUserId: m.linkedUserId,
              role: m.role,
            }))}
            accounts={accounts}
            currentUserId={ctx.user.id}
            pendingInvites={convitePorPessoa}
          />
        </section>

        <section>
          <h2 className="label">Definições</h2>
          <ul className="card divide-y divide-hair2 overflow-hidden">
            <li>
              <Folha
                titulo="Mudar o nome"
                classeDoBotao={LINHA}
                botao={<Linha nome="Nome" valor={ctx.space.name} />}
              >
                <RenameSpaceForm currentName={ctx.space.name} />
              </Folha>
            </li>
            <li>
              <Folha
                titulo="Categorias"
                classeDoBotao={LINHA}
                botao={
                  <Linha
                    nome="Categorias"
                    valor={
                      custom.length > 0
                        ? quantos(custom.length, "própria deste ambiente", "próprias deste ambiente")
                        : "As que já vêm com a app"
                    }
                  />
                }
              >
                <CategoriesManager custom={custom} defaults={defaults} />
              </Folha>
            </li>
            {ctx.spaces.length > 1 ? (
              <li>
                <Folha
                  titulo="Ordem dos ambientes"
                  classeDoBotao={LINHA}
                  botao={<Linha nome="Ordem dos ambientes" valor={quantos(ctx.spaces.length, "ambiente")} />}
                >
                  <SpaceOrderManager
                    spaces={ctx.spaces.map((s) => ({ id: s.id, name: s.name }))}
                    currentId={ctx.space.id}
                  />
                </Folha>
              </li>
            ) : null}
            {podePassarSaldo ? (
              <li>
                <Link href="/acertos" className={LINHA}>
                  <Linha nome="Passar o saldo para outro ambiente" valor="Faz-se em Acertos" />
                </Link>
              </li>
            ) : null}
            <li>
              <Link href="/ambientes/novo" className={LINHA}>
                <Linha nome="Criar outro ambiente" valor="Contas à parte destas" />
              </Link>
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
}

function Linha({ nome, valor }: { nome: string; valor: string }) {
  return (
    <>
      <span className="min-w-0">
        <span className="block text-sm font-medium text-fg">{nome}</span>
        <span className="block break-words text-[0.8125rem] text-fg-muted">{valor}</span>
      </span>
      <Icone nome="seta" tamanho={16} className="shrink-0 text-fg-faint" />
    </>
  );
}
