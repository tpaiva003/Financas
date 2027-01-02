import { getRepository } from "@/lib/data";
import { householdUsers } from "@/lib/users";

/**
 * O nome de cada conta, para quem administra não ler identificadores.
 *
 * Só para páginas que já verificaram que é um administrador. Se a leitura
 * falhar, quem usa isto mostra o identificador, que continua a ser verdade.
 */
export async function nomesDasContas(): Promise<Map<string, string>> {
  const extra = await getRepository().listAppUsers().catch(() => []);
  return new Map([...householdUsers(), ...extra].map((u) => [u.id, u.name]));
}
