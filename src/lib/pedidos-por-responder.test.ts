import { describe, expect, it } from "vitest";
import { separarPedidos } from "./pedidos-por-responder";

const pedidos = (["novo", "a-tratar", "a-aguardar", "resolvido", "fechado"] as const).map(
  (status) => ({ status }),
);
const estados = (l: { status: string }[]) => l.map((p) => p.status);

describe("de quem é a vez num pedido", () => {
  it("quem abriu responde ao que está à espera dele", () => {
    const s = separarPedidos(pedidos, "pessoa");
    expect(estados(s.porResponder)).toEqual(["a-aguardar"]);
    expect(estados(s.aEspera)).toEqual(["novo", "a-tratar"]);
  });

  it("para quem atende é ao contrário", () => {
    const s = separarPedidos(pedidos, "equipa");
    expect(estados(s.porResponder)).toEqual(["novo", "a-tratar"]);
    expect(estados(s.aEspera)).toEqual(["a-aguardar"]);
  });

  it("nenhum pedido se perde nem aparece duas vezes", () => {
    for (const lado of ["pessoa", "equipa"] as const) {
      const s = separarPedidos(pedidos, lado);
      expect([...s.porResponder, ...s.aEspera, ...s.terminados]).toHaveLength(pedidos.length);
      expect(estados(s.terminados)).toEqual(["resolvido", "fechado"]);
    }
  });
});
