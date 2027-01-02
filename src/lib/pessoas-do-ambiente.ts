/**
 * O que se diz de cada pessoa do ambiente, e o que se lhe pode fazer.
 *
 * Os papéis são "full" e "submitter" na base de dados, e um convite por aceitar
 * vive noutra tabela. Aqui vira uma frase que se percebe e a lista de ações que
 * fazem sentido para essa pessoa, sem botões que o servidor ia recusar.
 */

export interface PessoaDoAmbiente {
  linkedUserId?: string | null;
  role?: "full" | "submitter";
}

export type SituacaoDaPessoa = "tudo" | "submete" | "convidada" | "sem-acesso";

export type AcaoDaPessoa =
  | "editar"
  | "dar-acesso"
  | "associar"
  | "cancelar-convite"
  | "revogar"
  | "sair"
  | "retirar-acesso"
  | "eliminar";

export function situacaoDaPessoa(
  p: PessoaDoAmbiente,
  emailDoConvite: string | null,
): SituacaoDaPessoa {
  if (p.linkedUserId) return p.role === "submitter" ? "submete" : "tudo";
  return emailDoConvite ? "convidada" : "sem-acesso";
}

export const PAPEL_EM_PALAVRAS: Record<SituacaoDaPessoa, string> = {
  tudo: "Vê e regista tudo",
  submete: "Envia despesas, que alguém aprova",
  convidada: "Vai enviar despesas quando aceitar o convite",
  "sem-acesso": "Entra nas contas, mas não usa a app",
};

/**
 * **Só o próprio desliga a sua conta.** Por isso "sair" só aparece a quem está
 * a ver a sua linha, e "retirar-acesso", que é outra decisão e tem outra
 * confirmação, só nas dos outros.
 */
export function acoesDaPessoa(
  p: PessoaDoAmbiente,
  contexto: {
    emailDoConvite: string | null;
    souEu: boolean;
    quantasPessoas: number;
    haContasParaAssociar: boolean;
  },
): AcaoDaPessoa[] {
  const acoes: AcaoDaPessoa[] = ["editar"];
  switch (situacaoDaPessoa(p, contexto.emailDoConvite)) {
    case "tudo":
      acoes.push(contexto.souEu ? "sair" : "retirar-acesso");
      return acoes;
    case "submete":
      acoes.push("revogar");
      return acoes;
    case "convidada":
      acoes.push("dar-acesso");
      if (contexto.haContasParaAssociar) acoes.push("associar");
      acoes.push("cancelar-convite");
      break;
    case "sem-acesso":
      acoes.push("dar-acesso");
      if (contexto.haContasParaAssociar) acoes.push("associar");
      break;
  }
  if (contexto.quantasPessoas > 1) acoes.push("eliminar");
  return acoes;
}
