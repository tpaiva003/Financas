"use client";

/**
 * Um investimento, em cartão.
 *
 * Numa carteira com uma dúzia de ações, o que a pessoa faz é procurar uma, e
 * para isso o emblema com cor própria vale mais do que qualquer texto. Ficam os
 * números que interessam ao relance; o cartão inteiro abre a ficha, e o resto
 * está no menu.
 *
 * **Um cartão por ativo, nunca por compra.** Comprar hoje mais da mesma ação não
 * cria um cartão novo: acrescenta um movimento ao que já existe, e o cartão
 * atualiza-se. A importação já se comportava assim (procura o ativo pelo nome
 * antes de criar), e o "Registar" do menu fecha o mesmo círculo à mão.
 */

import { useCallback, useState, useTransition } from "react";
import Link from "next/link";
import { formatCents, monogramFor } from "@/lib/domain";
import { moverAtivoAction } from "@/app/(app)/actions/patrimonio";
import { QuickTradeForm } from "./QuickTradeForm";
import { Painel } from "./patrimonio/Painel";
import { MenuDeLinha } from "./ui/MenuDeLinha";

export interface InvestmentCardData {
  id: string;
  name: string;
  symbol: string | null;
  /** Há domínio de marca gravado? Sem ele nem se pede o logo. */
  temLogo?: boolean;
  quantity: number;
  /** Custo médio por unidade. */
  unitCostCents: number | null;
  /** Cotação atual por unidade. */
  unitPriceCents: number | null;
  currentValueCents: number;
  /** Ganho total, quando há preço para o calcular. */
  gainCents: number | null;
  gainPct: number | null;
  tradeCount: number;
  /** A bolsa como a corretora a escreve. Vem do ficheiro importado. */
  exchange?: string | null;
  /** Dá para mover este cartão? Só quando a lista não está filtrada. */
  podeMover?: boolean;
  primeiro?: boolean;
  ultimo?: boolean;
  /** A data do fecho, quando há cotação. */
  quoteDate?: string | null;
  /**
   * Porque é que não há cotação, quando não há.
   *
   * O cartão dizia só "sem cotação" e mais nada. "A fonte recusou o pedido" e
   * "este símbolo não existe" são problemas opostos — um espera-se, o outro
   * corrige-se à mão — e sem o motivo não havia como saber qual era.
   */
  quoteProblem?: string | null;
}

/** Quantidades vêm com casas decimais nos ETF fracionados; inteiros ficam limpos. */
function fmtQty(q: number): string {
  const s = Number.isInteger(q) ? String(q) : q.toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
  return s.replace(".", ",");
}

export function InvestmentCard({ data }: { data: InvestmentCardData }) {
  const [registando, setRegistando] = useState(false);
  const [, correr] = useTransition();
  const fechar = useCallback(() => setRegistando(false), []);
  const { letters, hue } = monogramFor(data.symbol, data.name);

  const ganhoPositivo = data.gainCents !== null && data.gainCents >= 0;
  const ficha = `/patrimonio/ativos/${data.id}`;

  function mover(dir: "cima" | "baixo") {
    const fd = new FormData();
    fd.set("id", data.id);
    fd.set("dir", dir);
    correr(() => moverAtivoAction(fd));
  }

  return (
    /* Com o menu aberto o cartão sobe: o de baixo pinta-se depois e tapava-o. */
    <li className="card relative p-4 transition-colors focus-within:z-10 hover:bg-panel2/60">
      <div className="flex items-start gap-3">
        {/*
          O emblema. A cor sai do próprio símbolo e é sempre a mesma, o que dá
          memória visual à carteira. Ver `domain/monogram.ts` para a razão de
          não irmos buscar logos a um serviço externo.
        */}
        {/*
          O logo por cima do monograma, e o monograma sempre por baixo.

          O logo vem da rota `/api/logo/[id]` desta app e nunca do browser: um
          serviço de logos pedido pelo browser ficaria com a lista exacta das
          ações de quem usa a app. Ver o cabeçalho dessa rota.

          O monograma fica **debaixo** e não como alternativa condicional: um
          ícone que falha a carregar deixa o quadrado vazio, e assim o que se vê
          é sempre alguma coisa. É também o que evita o salto de disposição
          enquanto a imagem não chega.
        */}
        <span
          aria-hidden="true"
          className="relative grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-inner font-mono text-sm font-semibold tracking-tight"
          style={{
            backgroundColor: `hsl(${hue} 45% 88%)`,
            color: `hsl(${hue} 55% 24%)`,
          }}
        >
          {letters}
          {data.temLogo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/api/logo/${data.id}`}
              alt=""
              loading="lazy"
              onError={(e) => {
                // Um logo que não veio esconde-se e fica o monograma. Um ícone
                // partido numa carteira lê-se como avaria da app.
                e.currentTarget.style.display = "none";
              }}
              className="absolute inset-0 h-full w-full bg-white object-contain p-1.5"
            />
          ) : null}
        </span>

        <div className="min-w-0 flex-1">
          {/* A ligação cobre o cartão inteiro; o menu fica por cima dela. */}
          <Link
            href={ficha}
            className="line-clamp-2 text-sm font-medium text-fg after:absolute after:inset-0 after:rounded-2xl"
          >
            {data.name}
          </Link>
          <p className={`mt-0.5 text-[0.8125rem] ${data.symbol ? "text-fg-muted" : "text-warn"}`}>
            {data.symbol ? <span className="font-mono">{data.symbol.toUpperCase()}</span> : "Sem símbolo de bolsa"}
            {/* A praça é o que distingue duas empresas com nomes parecidos em
                países diferentes. */}
            {data.exchange ? ` · ${data.exchange}` : ""}
          </p>
        </div>

        <div className="relative z-10 -mr-2 -mt-1">
          <MenuDeLinha rotulo={`Ações de ${data.name}`}>
            <button type="button" className="menu-item" onClick={() => setRegistando(true)}>
              Registar compra ou venda
            </button>
            {/* Mover só aparece com a lista inteira à vista: arrumar o que está
                filtrado mexe em posições que não se veem. */}
            {data.podeMover && !data.primeiro ? (
              <button type="button" className="menu-item" onClick={() => mover("cima")}>
                Mover para trás
              </button>
            ) : null}
            {data.podeMover && !data.ultimo ? (
              <button type="button" className="menu-item" onClick={() => mover("baixo")}>
                Mover para a frente
              </button>
            ) : null}
          </MenuDeLinha>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3">
        <p className="font-display text-xl font-semibold tracking-tight tnum text-fg">
          <span className="dinheiro">{formatCents(data.currentValueCents)}</span>
        </p>
        {/* Sem cotação não há ganho nenhum para mostrar, e dizê-lo é melhor do
            que mostrar zero, que se leria como "não subiu nem desceu". */}
        {data.gainCents === null ? (
          <p className="text-[0.8125rem] text-warn">Sem cotação</p>
        ) : (
          <p className={`font-mono text-sm tnum ${ganhoPositivo ? "text-credit" : "text-debt"}`}>
            {ganhoPositivo ? "+" : ""}
            <span className="dinheiro">{formatCents(data.gainCents)}</span>
            {data.gainPct !== null
              ? ` (${ganhoPositivo ? "+" : ""}${data.gainPct.toFixed(1).replace(".", ",")}%)`
              : ""}
          </p>
        )}
      </div>

      {/* As unidades saem no modo privacidade: com a cotação, que é pública,
          dizem quanto lá está. Os preços por unidade sozinhos não. */}
      <p className="mt-1 text-[0.8125rem] text-fg-muted">
        <span className="so-aberto">{fmtQty(data.quantity)} un. </span>
        {data.unitCostCents === null ? null : (
          <>
            a <span className="preco-un">{formatCents(data.unitCostCents)}</span>
          </>
        )}
        {data.unitPriceCents === null ? null : (
          <>
            {data.unitCostCents === null ? "" : ", "}hoje a{" "}
            <span className="preco-un">{formatCents(data.unitPriceCents)}</span>
          </>
        )}
      </p>
      {data.gainCents === null && data.quoteProblem ? (
        <p className="mt-1 text-[0.8125rem] leading-snug text-fg-muted">{data.quoteProblem}</p>
      ) : null}

      {registando ? (
        <Painel titulo={`Registar em ${data.symbol ? data.symbol.toUpperCase() : data.name}`} aoFechar={fechar}>
          <QuickTradeForm
            assetId={data.id}
            unitPriceCents={data.unitPriceCents}
            maxQuantity={data.quantity}
            onDone={fechar}
          />
        </Painel>
      ) : null}
    </li>
  );
}
