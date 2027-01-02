/**
 * O que se diz a quem não conseguiu entrar.
 *
 * Nunca se diz se o email existe. O que se separa é "os dados não batem certo"
 * de "a culpa é nossa": mandar alguém confirmar a palavra-chave quando o que
 * falhou foi a rede faz a pessoa mudar uma palavra-chave que estava certa.
 */
export function mensagemDeEntrada(codigo: string): string {
  if (codigo === "CredentialsSignin") {
    return "O email ou a palavra-chave não estão certos. Confirma os dois e tenta outra vez.";
  }
  if (codigo === "AccessDenied") {
    return "Não foi possível entrar com essa conta. Entra com o email do convite e a tua palavra-chave.";
  }
  return "Não conseguimos responder agora. Verifica a ligação à internet e tenta outra vez daqui a pouco.";
}
