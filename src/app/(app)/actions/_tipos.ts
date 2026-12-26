/**
 * O que quase todas as Server Actions devolvem ao formulário.
 *
 * Vive sem importar nada, para os componentes de cliente lhe chegarem sem
 * tocarem em código de servidor.
 */

export interface ActionState {
  error?: string;
  ok?: boolean;
  /** Mensagem de sucesso opcional (ex.: "12 despesas importadas"). */
  message?: string;
}
