import { ticketAberto, type TicketStatus } from "@/lib/domain";

/**
 * De quem é a vez de falar num pedido de ajuda.
 *
 * O mesmo estado quer dizer coisas opostas conforme o lado: "a-aguardar" é
 * trabalho para quem abriu o pedido e descanso para quem responde. As duas
 * listas separam-se pela mesma conta, para nunca discordarem.
 */
export function separarPedidos<T extends { status: TicketStatus }>(
  pedidos: readonly T[],
  lado: "pessoa" | "equipa",
): { porResponder: T[]; aEspera: T[]; terminados: T[] } {
  const porResponder: T[] = [];
  const aEspera: T[] = [];
  const terminados: T[] = [];
  for (const p of pedidos) {
    if (!ticketAberto(p.status)) terminados.push(p);
    else if ((p.status === "a-aguardar") === (lado === "pessoa")) porResponder.push(p);
    else aEspera.push(p);
  }
  return { porResponder, aEspera, terminados };
}

/** Os estados vistos por quem responde. "À espera de ti" seria de quem? */
export const ESTADO_PARA_A_EQUIPA: Record<TicketStatus, string> = {
  novo: "Por ler",
  "a-tratar": "A ser tratado",
  "a-aguardar": "À espera da pessoa",
  resolvido: "Resolvido",
  fechado: "Fechado",
};
