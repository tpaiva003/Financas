/**
 * Juntar, dar nome e separar comerciantes.
 *
 * **Funções puras que devolvem um plano.** Cada operação recebe o que está
 * guardado e diz o que gravar e o que apagar; quem fala com a base de dados é a
 * action. É aqui que se garante que não há cadeias nem ciclos, e por isso é
 * aqui que se testa.
 *
 * **Duas formas de linha guardada.** Origem diferente do destino é uma junção.
 * Origem igual ao destino é só um nome dado ao grupo.
 *
 * **O que se guarda é sempre plano:** toda a origem aponta diretamente para o
 * comerciante final. Ainda assim a leitura não confia nisso: duas pessoas a
 * juntar ao mesmo tempo podem gravar A→B e B→C, e um relatório não pode perder
 * despesas nem ficar às voltas por causa disso.
 */

import {
  baseMerchant,
  normalizeDescription,
  suggestMerges,
  type MerchantAliases,
  type MergeSuggestion,
} from "./merchants";

/** Uma alcunha como fica guardada, sem o ambiente. */
export interface AlcunhaGuardada {
  originKey: string;
  targetKey: string;
  targetName: string;
}

export interface PlanoDeAlcunhas {
  gravar: AlcunhaGuardada[];
  /** Chaves de origem a apagar. */
  apagar: string[];
}

/** Um comerciante antes de qualquer junção. */
export interface MembroComerciante {
  key: string;
  label: string;
  source: "brand" | "words";
  count: number;
}

/** Um comerciante como aparece nos relatórios, com o que está lá dentro. */
export interface GrupoComerciante {
  key: string;
  label: string;
  count: number;
  /** Alguém lhe deu um nome próprio (e pode voltar ao original). */
  nomeDado: boolean;
  membros: MembroComerciante[];
}

/** A resposta das actions desta área. */
export interface ResultadoJuncao {
  error?: string;
  message?: string;
}

/**
 * O destino final de uma chave.
 *
 * Num ciclo não há final: escolhe-se a menor das chaves do ciclo, para que a
 * resposta seja a mesma entre por onde se entrar.
 */
function raizDe(key: string, destinos: Map<string, string>): string {
  const caminho: string[] = [];
  let cur = key;
  for (;;) {
    const i = caminho.indexOf(cur);
    if (i >= 0) return caminho.slice(i).sort()[0]!;
    caminho.push(cur);
    const seguinte = destinos.get(cur);
    if (seguinte === undefined || seguinte === cur) return cur;
    cur = seguinte;
  }
}

const mapaDe = (rows: AlcunhaGuardada[]) => new Map(rows.map((r) => [r.originKey, r.targetKey]));

/**
 * O nome de um grupo: o da junção ganha ao que o destino tinha sozinho.
 *
 * O antigo fica guardado e volta quando se desfaz a última junção.
 */
function nomeDoGrupo(raiz: string, rows: AlcunhaGuardada[]): string | undefined {
  const diretas = rows
    .filter((r) => r.targetKey === raiz)
    .sort((a, b) => (a.originKey < b.originKey ? -1 : 1));
  return (diretas.find((r) => r.originKey !== raiz) ?? diretas[0])?.targetName;
}

/** As mesmas junções, com cada origem a apontar diretamente para o fim. */
export function achatarAlcunhas(rows: AlcunhaGuardada[]): AlcunhaGuardada[] {
  const destinos = mapaDe(rows);
  const nomes = new Map<string, string>();
  const out: AlcunhaGuardada[] = [];
  for (const r of rows) {
    const raiz = raizDe(r.originKey, destinos);
    if (r.originKey === raiz) {
      // Ou é o nome próprio do grupo, ou é a volta de um ciclo, que se deita fora.
      if (r.targetKey === raiz) out.push(r);
      continue;
    }
    if (!nomes.has(raiz)) nomes.set(raiz, nomeDoGrupo(raiz, rows) ?? r.targetName);
    out.push({ originKey: r.originKey, targetKey: raiz, targetName: nomes.get(raiz)! });
  }
  return out;
}

/**
 * O que os relatórios passam ao `identifyMerchant`.
 *
 * O próprio destino também entra: senão o grupo tinha dois nomes, o da junção e
 * o original, e ficava o da primeira despesa que aparecesse.
 */
export function resolverAlcunhas(rows: AlcunhaGuardada[]): MerchantAliases {
  const out = Object.create(null) as MerchantAliases;
  const planas = achatarAlcunhas(rows);
  const raizes = new Map<string, string>();
  for (const { targetKey } of planas) {
    if (!raizes.has(targetKey)) raizes.set(targetKey, nomeDoGrupo(targetKey, planas)!);
  }
  for (const [key, label] of raizes) out[key] = { key, label };
  for (const r of planas) out[r.originKey] = { key: r.targetKey, label: raizes.get(r.targetKey)! };
  return out;
}

/** Só as diferenças entre o que está guardado e o que se quer. */
function diferenca(guardadas: AlcunhaGuardada[], desejadas: AlcunhaGuardada[]): PlanoDeAlcunhas {
  const antes = new Map(guardadas.map((r) => [r.originKey, r]));
  const depois = new Set(desejadas.map((r) => r.originKey));
  return {
    gravar: desejadas
      .filter((r) => {
        const a = antes.get(r.originKey);
        return !a || a.targetKey !== r.targetKey || a.targetName !== r.targetName;
      })
      .map(({ originKey, targetKey, targetName }) => ({ originKey, targetKey, targetName })),
    apagar: guardadas.map((r) => r.originKey).filter((k) => !depois.has(k)),
  };
}

/**
 * Junta vários comerciantes num só. `null` quando já são todos o mesmo.
 *
 * O que já estava junto a um deles vem atrás, a apontar diretamente para o novo
 * destino: é isto que impede cadeias. E como o destino é sempre um final, nunca
 * passa a apontar para outro, não há ciclos.
 */
export function planoJuntar(
  guardadas: AlcunhaGuardada[],
  keys: string[],
  destino: string,
  nome: string,
): PlanoDeAlcunhas | null {
  const destinos = mapaDe(guardadas);
  const alvo = raizDe(destino, destinos);
  const juntar = new Set(keys.map((k) => raizDe(k, destinos)).filter((k) => k !== alvo));
  if (juntar.size === 0) return null;

  const desejadas: AlcunhaGuardada[] = [];
  for (const r of achatarAlcunhas(guardadas)) {
    if (juntar.has(r.originKey)) continue; // o nome próprio de quem deixa de ser final
    const mexe = juntar.has(r.targetKey) || (r.targetKey === alvo && r.originKey !== alvo);
    desejadas.push(mexe ? { ...r, targetKey: alvo, targetName: nome } : r);
  }
  for (const k of juntar) desejadas.push({ originKey: k, targetKey: alvo, targetName: nome });
  return diferenca(guardadas, desejadas);
}

/** Dá nome a um comerciante, junto ou não. */
export function planoDarNome(
  guardadas: AlcunhaGuardada[],
  key: string,
  nome: string,
): PlanoDeAlcunhas {
  const alvo = raizDe(key, mapaDe(guardadas));
  const desejadas = achatarAlcunhas(guardadas)
    .filter((r) => r.originKey !== alvo)
    .map((r) => (r.targetKey === alvo ? { ...r, targetName: nome } : r));
  desejadas.push({ originKey: alvo, targetKey: alvo, targetName: nome });
  return diferenca(guardadas, desejadas);
}

/** Volta ao nome que o comerciante tinha. As junções ficam. */
export function planoTirarNome(
  guardadas: AlcunhaGuardada[],
  key: string,
  nomeOriginal: string,
): PlanoDeAlcunhas {
  const alvo = raizDe(key, mapaDe(guardadas));
  return diferenca(
    guardadas,
    achatarAlcunhas(guardadas)
      .filter((r) => r.originKey !== alvo)
      .map((r) => (r.targetKey === alvo ? { ...r, targetName: nomeOriginal } : r)),
  );
}

/** Tira um comerciante do grupo onde foi junto. Os outros ficam como estavam. */
export function planoSeparar(guardadas: AlcunhaGuardada[], origem: string): PlanoDeAlcunhas {
  return diferenca(
    guardadas,
    achatarAlcunhas(guardadas).filter((r) => r.originKey !== origem || r.targetKey === origem),
  );
}

/**
 * Os comerciantes de uma lista de descrições, com o que está junto em cada um.
 *
 * Recebe só as descrições que quem está a ver pode ver. Uma junção feita com
 * uma despesa pessoal de outra pessoa não aparece aqui.
 */
export function agruparComerciantes(
  descricoes: string[],
  guardadas: AlcunhaGuardada[],
): GrupoComerciante[] {
  const bases = new Map<string, MembroComerciante>();
  for (const d of descricoes) {
    const b = baseMerchant(d);
    // Sem nada de útil na descrição ("TRANSFERENCIA") não há sítio nenhum a juntar.
    if (!b.key) continue;
    const cur = bases.get(b.key);
    if (cur) cur.count++;
    else {
      bases.set(b.key, {
        key: b.key,
        label: b.label,
        source: b.source === "brand" ? "brand" : "words",
        count: 1,
      });
    }
  }

  const aliases = resolverAlcunhas(guardadas);
  const comNome = new Set(
    guardadas.filter((r) => r.originKey === r.targetKey).map((r) => r.originKey),
  );
  const grupos = new Map<string, GrupoComerciante>();
  for (const m of bases.values()) {
    const key = aliases[m.key]?.key ?? m.key;
    const cur = grupos.get(key);
    if (cur) {
      cur.count += m.count;
      cur.membros.push(m);
    } else {
      grupos.set(key, {
        key,
        label: aliases[m.key]?.label ?? m.label,
        count: m.count,
        nomeDado: comNome.has(key),
        membros: [m],
      });
    }
  }
  return [...grupos.values()].sort((a, b) => a.label.localeCompare(b.label, "pt"));
}

export interface PropostaDeJuncao {
  /** Identifica a pergunta, para uma recusa não voltar logo a seguir. */
  id: string;
  grupos: { key: string; label: string; count: number }[];
  destino: string;
  nome: string;
  reason: MergeSuggestion["reason"];
}

/** "padaria central" -> "Padaria Central": é um nome a propor, não um extrato. */
function comMaiusculas(s: string): string {
  return s
    .split(" ")
    .map((p) => (p.length > 2 ? p[0]!.toUpperCase() + p.slice(1) : p))
    .join(" ");
}

/**
 * O nome para um grupo que ainda não tem nenhum.
 *
 * A chave e não o rótulo: o rótulo é a primeira descrição que apareceu, e trazia
 * atrás um "lda gaia" que não faz falta. E se o que os liga é a primeira
 * palavra, é ela o nome: três balcões da mesma casa não se chamam como um deles.
 */
function nomeComum(
  grupos: GrupoComerciante[],
  destino: GrupoComerciante,
  reason: MergeSuggestion["reason"],
): string {
  const primeira = destino.key.split(" ")[0]!;
  const todos = grupos.every((g) => g.key.split(" ")[0] === primeira);
  return reason === "primeira palavra" && todos ? primeira : destino.key;
}

const temMarca = (g: GrupoComerciante) => g.membros.some((m) => m.source === "brand");

/** Quem fica quando não se diz: a marca conhecida, senão o que mais aparece. */
export function escolherDestino(grupos: GrupoComerciante[]): GrupoComerciante {
  return [...grupos].sort(
    (a, b) => Number(temMarca(b)) - Number(temMarca(a)) || b.count - a.count,
  )[0]!;
}

/** Ainda se chama como vinha no extrato: nem marca, nem nome dado por alguém. */
const semNome = (g: GrupoComerciante) =>
  g.membros.some((m) => m.key === g.key && m.source === "words" && m.label === g.label);

/** O nome com que fica quando não se escreve nenhum: o que já é um nome mantém-se. */
export function nomeProposto(g: GrupoComerciante): string {
  return semNome(g) ? comMaiusculas(g.label) : g.label;
}

/**
 * As perguntas "são o mesmo sítio?" que vale a pena fazer.
 *
 * Compara cada comerciante original e só depois vê em que grupo está: assim o
 * que já está junto nunca volta a ser proposto, e uma variante nova é proposta
 * para o grupo inteiro. Duas marcas conhecidas nunca se propõem entre si: se a
 * lista as distingue ("Uber" e "Uber Eats"), é porque são coisas diferentes.
 */
export function proporJuncoes(grupos: GrupoComerciante[]): PropostaDeJuncao[] {
  const porTexto = new Map<string, GrupoComerciante>();
  for (const g of grupos) {
    for (const m of g.membros) {
      const texto = m.source === "brand" ? normalizeDescription(m.label) : m.key;
      if (!porTexto.has(texto)) porTexto.set(texto, g);
    }
  }

  const out: PropostaDeJuncao[] = [];
  for (const s of suggestMerges([...porTexto.keys()])) {
    let envolvidos = [...new Set(s.keys.map((k) => porTexto.get(k)!))];
    if (envolvidos.filter(temMarca).length > 1) envolvidos = envolvidos.filter((g) => !temMarca(g));
    if (envolvidos.length < 2) continue;
    const destino = escolherDestino(envolvidos);
    out.push({
      id: envolvidos.map((g) => g.key).sort().join("|"),
      grupos: envolvidos.map(({ key, label, count }) => ({ key, label, count })),
      destino: destino.key,
      nome: semNome(destino) ? comMaiusculas(nomeComum(envolvidos, destino, s.reason)) : destino.label,
      reason: s.reason,
    });
  }
  // O que mais aparece primeiro: é onde uma resposta muda mais o relatório.
  const peso = (p: PropostaDeJuncao) => p.grupos.reduce((n, g) => n + g.count, 0);
  return out.sort((a, b) => peso(b) - peso(a));
}
