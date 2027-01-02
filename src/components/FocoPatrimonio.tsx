/**
 * As pastilhas que escolhem o que o resumo conta.
 *
 * **Ligações, e não botões com estado no cliente.** O foco vai no endereço
 * (`/patrimonio?foco=investimento`), por isso sobrevive a um recarregamento,
 * pode ser guardado nos favoritos e funciona sem um único byte de JavaScript.
 *
 * Levavam o valor de cada parte, em quatro caixas por cima do número que se vem
 * ver. Essa comparação já está em "Onde está", com barras, no mesmo ecrã.
 */

import { FOCOS, type FocoId } from "@/lib/domain";
import { Segmentos } from "./ui/Segmentos";

export function FocoPatrimonio({ atual }: { atual: FocoId }) {
  return (
    <Segmentos
      rotulo="O que este resumo conta"
      atual={atual}
      opcoes={FOCOS.map((f) => ({
        id: f.id,
        label: f.label,
        // "Tudo" é o endereço limpo: é o que está por omissão.
        href: f.id === "tudo" ? "/patrimonio" : `/patrimonio?foco=${f.id}`,
      }))}
    />
  );
}
