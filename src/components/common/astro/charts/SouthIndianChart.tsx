import { Fragment } from "react";
import { cn } from "@/lib/utils/cn";
import { bySign, lines, paint, type ChartProps } from "./chart-types";

const CELL = 75;
const S = CELL * 4;

/** Grid cell (column, row) of each sign: Pisces top-left, then clockwise. */
const CELLS: [number, number][] = [
  [1, 0], // Aries
  [2, 0],
  [3, 0],
  [3, 1],
  [3, 2],
  [3, 3],
  [2, 3],
  [1, 3],
  [0, 3],
  [0, 2],
  [0, 1],
  [0, 0], // Pisces
];

/** The grid: outer columns and rows, plus the dividers in the middle of each side. */
const GRID =
  `M${CELL} 0V${S}M${S - CELL} 0V${S}M0 ${CELL}H${S}M0 ${S - CELL}H${S}` +
  `M${S / 2} 0V${CELL}M${S / 2} ${S - CELL}V${S}M0 ${S / 2}H${CELL}M${S - CELL} ${S / 2}H${S}`;

/**
 * South Indian (square) chart: signs are fixed round the edge, Pisces at the
 * top left; the ascendant's sign is marked with a diagonal and "Asc".
 * Same props and colour rules as the North Indian chart.
 */
export function SouthIndianChart({
  lagnaRashi,
  placements,
  short,
  rashiNames,
  marks,
  label,
  title,
  palette,
  className,
}: ChartProps) {
  const groups = bySign(placements);
  const surface = paint(palette, "surface");
  const subtle = paint(palette, "subtle");
  const line = paint(palette, "line");
  const muted = paint(palette, "muted");
  const accent = paint(palette, "accent");
  const text = paint(palette, "text");

  return (
    <svg viewBox={`-2 -2 ${S + 4} ${S + 4}`} role="img" aria-label={label} className={cn("text-fg", className)}>
      <rect x={0} y={0} width={S} height={S} rx={6} fill={surface.color} className={surface.className} />
      {/* The empty middle of the grid. */}
      <rect x={CELL} y={CELL} width={CELL * 2} height={CELL * 2} fill={subtle.color} className={subtle.className} />
      <path d={GRID} fill="none" stroke={line.color} strokeWidth={1.2} className={line.className} />
      <rect
        x={0}
        y={0}
        width={S}
        height={S}
        rx={6}
        fill="none"
        stroke={line.color}
        strokeWidth={1.5}
        className={line.className}
      />
      {title ? (
        <text
          x={S / 2}
          y={S / 2 + 5}
          textAnchor="middle"
          fontSize={14}
          fill={accent.color}
          className={cn("font-semibold", accent.className)}
        >
          {title}
        </text>
      ) : null}
      {CELLS.map(([column, row], rashi) => {
        const x = column * CELL;
        const y = row * CELL;
        const grahas = groups.get(rashi) ?? [];
        const rows = lines(grahas, 3);
        const isLagna = rashi === lagnaRashi;
        return (
          <g key={rashi}>
            <text x={x + 5} y={y + 13} fontSize={9} fill={muted.color} className={muted.className}>
              {rashiNames[rashi]}
            </text>
            {isLagna ? (
              <>
                <path
                  d={`M${x + CELL - 22} ${y}L${x + CELL} ${y + 22}`}
                  stroke={accent.color}
                  strokeWidth={1.5}
                  className={accent.className}
                />
                <text
                  x={x + CELL / 2}
                  y={y + CELL - 7}
                  textAnchor="middle"
                  fontSize={9}
                  fill={accent.color}
                  className={cn("font-semibold", accent.className)}
                >
                  {marks.lagna}
                </text>
              </>
            ) : null}
            {rows.map((items, index) => (
              <text
                key={index}
                x={x + CELL / 2}
                y={y + CELL / 2 + 6 + (index - (rows.length - 1) / 2) * 14}
                textAnchor="middle"
                fontSize={12}
                fill={text.color}
                className={cn("font-medium", text.className)}
              >
                {items.map((graha, i) => {
                  const retro = graha.retrograde && graha.id !== "rahu" && graha.id !== "ketu";
                  return (
                    <Fragment key={graha.id}>
                      {i > 0 ? " " : null}
                      {short[graha.id]}
                      {retro ? (
                        <tspan fontSize={8} dy={-4}>
                          {marks.retro}
                        </tspan>
                      ) : null}
                      {retro ? <tspan dy={4} /> : null}
                    </Fragment>
                  );
                })}
              </text>
            ))}
          </g>
        );
      })}
    </svg>
  );
}
