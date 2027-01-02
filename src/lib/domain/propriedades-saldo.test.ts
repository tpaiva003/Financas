/**
 * O que tem de ser verdade na divisão e no saldo, para QUALQUER despesa.
 *
 * Os outros testes fixam exemplos; estes fixam as regras, com centenas de casos
 * gerados a partir de sementes fixas.
 */

import { describe, expect, it } from "vitest";
import { computeBalance, simplifyDebts } from "./balance";
import { gerador, type Gerador } from "./gerador-de-teste";
import { allocateByWeights } from "./money";
import { canonicalKey, stableUid } from "./normalize";
import { diaDoMes, enumerateDue, nextOccurrence } from "./recurring";
import { computeShares } from "./split";
import type { Expense, NormalizedTransaction, Settlement, Split } from "./types";

const soma = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

function divisao(g: Gerador, pessoas: string[], cents: number): Split {
  const tipo = g.escolhe(["EQUAL", "PERCENT", "SHARES", "FIXED"] as const);
  if (tipo === "EQUAL") return { type: "EQUAL" };
  const weights: Record<string, number> = {};
  if (tipo === "SHARES") {
    // Pesos que não somam 100, com zeros e casas decimais pelo meio.
    pessoas.forEach((p) => (weights[p] = g.inteiro(0, 700) / 100));
    weights[pessoas[0]!] = g.inteiro(1, 700) / 100;
    return { type: "SHARES", weights };
  }
  const total = tipo === "PERCENT" ? 100 : cents;
  let resta = total;
  pessoas.forEach((p, i) => {
    const parte = i === pessoas.length - 1 ? resta : Math.trunc((resta * g.inteiro(0, 100)) / 100);
    weights[p] = parte;
    resta -= parte;
  });
  return { type: tipo, weights };
}

function despesas(g: Gerador, pessoas: string[], quantas: number): Expense[] {
  return Array.from({ length: quantas }, (_, i) => {
    const amountCents = g.inteiro(-50_000, 500_000);
    return {
      id: `e${i}`,
      uid: `u${i}`,
      description: `Despesa ${i}`,
      amountCents,
      currency: "EUR",
      transactionDate: `2026-${String(g.inteiro(1, 12)).padStart(2, "0")}-15`,
      payerId: g.escolhe(pessoas),
      kind: "shared",
      split: divisao(g, pessoas, amountCents),
      origin: "manual",
      status: "confirmed",
      ownerId: pessoas[0]!,
      createdBy: null,
      createdAt: "",
      updatedAt: "",
    } satisfies Expense;
  });
}

const PESSOAS = ["ana", "bruno", "carla", "diogo", "eva"];

describe("divisão: as partes somam sempre o total", () => {
  it("em todos os tipos, com 1 a 5 pessoas e montantes negativos", () => {
    const g = gerador(1);
    for (let k = 0; k < 2000; k++) {
      const pessoas = PESSOAS.slice(0, g.inteiro(1, 5));
      const cents = g.inteiro(-1_000_000, 1_000_000);
      const partes = Object.values(computeShares(cents, divisao(g, pessoas, cents), pessoas));
      expect(soma(partes)).toBe(cents);
      expect(partes.every(Number.isInteger)).toBe(true);
    }
  });

  it("ninguém se afasta mais de um cêntimo da sua parte exata, e peso zero não paga", () => {
    const g = gerador(2);
    for (let k = 0; k < 2000; k++) {
      const pesos = Array.from({ length: g.inteiro(1, 6) }, () => g.inteiro(0, 1000) / 10);
      pesos[0] = 1;
      const cents = g.inteiro(-1_000_000, 1_000_000);
      const total = soma(pesos);
      allocateByWeights(cents, pesos).forEach((parte, i) => {
        expect(Math.abs(parte - (cents * pesos[i]!) / total)).toBeLessThan(1.000001);
        if (pesos[i] === 0) expect(Math.abs(parte)).toBe(0);
      });
    }
  });
});

describe("saldo: soma zero, explica-se e não depende da ordem", () => {
  it("para ambientes de 2 a 5 pessoas, com acertos e entradas a meio", () => {
    const g = gerador(3);
    for (let k = 0; k < 200; k++) {
      const users = PESSOAS.slice(0, g.inteiro(2, 5));
      const expenses = despesas(g, users, 15);
      const settlements: Settlement[] = Array.from({ length: 3 }, (_, i) => ({
        id: `s${i}`,
        fromUserId: users[0]!,
        toUserId: users[1]!,
        amountCents: g.inteiro(1, 90_000),
        currency: "EUR",
        date: "2026-06-01",
        createdBy: null,
        createdAt: "",
      }));
      const participatesFrom = { [users.at(-1)!]: g.escolhe([null, "2026-07-01"]) };
      const p = { users, expenses, settlements, participatesFrom };
      const { netByUser, contributions } = computeBalance(p);

      expect(soma(Object.values(netByUser))).toBe(0);
      for (const c of contributions) expect(soma(Object.values(c.deltas))).toBe(0);
      for (const u of users) {
        expect(soma(contributions.map((c) => c.deltas[u] ?? 0))).toBe(netByUser[u]);
      }
      expect(computeBalance({ ...p, expenses: g.baralha(expenses) }).netByUser).toEqual(netByUser);

      // Pagar o que é sugerido põe toda a gente a zero.
      const pagos = simplifyDebts(netByUser).map((t, i) => ({
        ...settlements[0]!,
        ...t,
        id: `p${i}`,
      }));
      const depois = computeBalance({ ...p, settlements: [...settlements, ...pagos] }).netByUser;
      expect(Object.values(depois).every((n) => n === 0)).toBe(true);
      expect(pagos.length).toBeLessThan(users.length);
    }
  });

  it("quem pagou não muda o que cada um suporta", () => {
    const g = gerador(4);
    for (const e of despesas(g, PESSOAS, 200)) {
      const suporta = (payerId: string) => {
        const { deltas } = computeBalance({
          users: PESSOAS,
          expenses: [{ ...e, payerId }],
          settlements: [],
        }).contributions[0]!;
        return PESSOAS.map((u) => (u === payerId ? e.amountCents : 0) - deltas[u]!);
      };
      expect(suporta("ana")).toEqual(suporta("eva"));
    }
  });
});

describe("UID: estável e sem juntar o que é diferente", () => {
  it("a mesma transação dá o mesmo UID; mudar um campo dá outro", () => {
    const g = gerador(5);
    const vistos = new Map<string, string>();
    for (let k = 0; k < 1000; k++) {
      const tx: NormalizedTransaction = {
        source: g.escolhe(["Banco A", "Banco B"]),
        description: g.escolhe(["Café Central", "Metro", "Padaria"]),
        amountCents: g.inteiro(-3000, 3000),
        currency: "EUR",
        transactionDate: `2026-01-${String(g.inteiro(1, 28)).padStart(2, "0")}`,
      };
      const uid = stableUid(tx);
      expect(stableUid({ ...tx, description: `  ${tx.description.toUpperCase()} ` })).toBe(uid);
      expect(stableUid(tx, 1)).not.toBe(uid);
      expect(vistos.get(uid) ?? canonicalKey(tx)).toBe(canonicalKey(tx));
      vistos.set(uid, canonicalKey(tx));
    }
  });
});

describe("recorrências: datas que existem e nenhuma a mais nem a menos", () => {
  it("em 29, 30 e 31, em fevereiro e na mudança de ano", () => {
    const existe = (d: string) => new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
    for (const inicio of ["2027-12-29", "2027-12-30", "2027-12-31", "2028-02-29", "2026-01-31"]) {
      for (const freq of ["weekly", "monthly", "yearly"] as const) {
        let d = inicio;
        for (let i = 0; i < 40; i++) {
          const seguinte = nextOccurrence(d, freq);
          expect(existe(seguinte)).toBe(true);
          const meses =
            Number(seguinte.slice(0, 4)) * 12 + Number(seguinte.slice(5, 7)) -
            (Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7)));
          if (freq === "monthly") expect(meses).toBe(1);
          if (freq === "yearly") expect(meses).toBe(12);
          if (freq === "weekly") expect(Date.parse(seguinte) - Date.parse(d)).toBe(7 * 86_400_000);
          d = seguinte;
        }
      }
    }
  });

  it("abrir a app muitas vezes ou uma só gera exatamente as mesmas datas", () => {
    const g = gerador(6);
    for (let k = 0; k < 100; k++) {
      const nextDate = `2026-01-${String(g.inteiro(1, 31)).padStart(2, "0")}`;
      const frequency = g.escolhe(["weekly", "monthly"] as const);
      const deUmaVez = enumerateDue({ nextDate, frequency, asOf: "2027-06-30" });
      // O dia pedido viaja com a recorrente, como na base de dados: a próxima
      // data sozinha esquece-o ao passar por fevereiro.
      const anchorDay = diaDoMes(nextDate);
      let cur = nextDate;
      const aosPoucos: string[] = [];
      for (const asOf of ["2026-02-10", "2026-03-31", "2026-12-31", "2027-06-30"]) {
        const r = enumerateDue({ nextDate: cur, anchorDay, frequency, asOf });
        aosPoucos.push(...r.occurrences);
        cur = r.nextDate;
      }
      expect(aosPoucos).toEqual(deUmaVez.occurrences);
      expect(cur).toBe(deUmaVez.nextDate);
    }
  });
});
