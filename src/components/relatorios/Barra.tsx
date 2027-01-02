/**
 * A barra de um gasto, sempre no azul da marca.
 *
 * Cada categoria trazia a sua cor, e havia verdes e vermelhos entre elas, que
 * nesta app querem dizer quem recebe e quem deve. O nome está escrito na linha:
 * a cor não acrescentava nada.
 */
export function Barra({
  valor,
  max,
  apagada = false,
  marca,
}: {
  valor: number;
  max: number;
  apagada?: boolean;
  /** Um traço por cima da barra: a média, por exemplo. */
  marca?: number | null;
}) {
  const pct = (v: number) => Math.min(100, Math.max(0, (v / Math.max(max, 1)) * 100));
  return (
    <span aria-hidden className="relative block h-2 w-full rounded-full bg-panel2">
      {valor !== 0 ? (
        <span
          className={`block h-full rounded-full ${apagada ? "bg-fg-faint/40" : "bg-marca"}`}
          // Um estorno é negativo: a barra mostra a grandeza, o número o sinal.
          style={{ width: `${Math.max(1.5, pct(Math.abs(valor)))}%` }}
        />
      ) : null}
      {marca && marca > 0 ? (
        <span
          className="absolute -inset-y-1 w-0.5 rounded-full bg-fg ring-2 ring-panel"
          style={{ left: `calc(${pct(marca)}% - ${pct(marca) > 99 ? 2 : 1}px)` }}
        />
      ) : null}
    </span>
  );
}
