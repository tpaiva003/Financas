/**
 * Abrir a conversa a partir de qualquer sítio.
 *
 * O botão flutuava por cima do conteúdo e tapava valores. Passou para a barra
 * lateral e para o cabeçalho, longe do painel que abre, e os dois falam por um
 * evento em vez de partilharem um estado que obrigava o layout todo a ser
 * desenhado no cliente.
 */
export const EVENTO_CONVERSA = "rachar:conversa";

export function abrirConversa() {
  window.dispatchEvent(new Event(EVENTO_CONVERSA));
}
