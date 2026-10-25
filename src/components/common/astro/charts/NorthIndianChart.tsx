import { Fragment } from "react";
import { cn } from "@/lib/utils/cn";
import { bySign, lines, paint, type ChartProps } from "./chart-types";

/** Chart size in SVG units. */
const S = 300;
const H = S / 2;
const Q = S / 4;

/**
 * Each house: where its grahas sit (centre of the shape) and where its sign
 * number goes (towards the middle of the chart). House 1 is the top diamond;
 * houses run anticlockwise.
 */
const HOUSES: { centre: [number, number]; number: [number, number]; perLine: number }[] = [
  { centre: [H, Q - 4], number: [H, H - 22], perLine: 3 },
  { centre: [Q, 24], number: [Q, Q - 22], perLine: 3 },
  { centre: [26, Q], number: [Q - 24, Q + 2], perLine: 1 },
  { centre: [Q, H], number: [H - 22, H + 4], perLine: 3 },
  { centre: [26, S - Q], number: [Q - 24, S - Q + 4], perLine: 1 },
  { centre: [Q, S - 24], number: [Q, S - Q + 26], perLine: 3 },
  { centre: [H, S - Q + 4], number: [H, H + 28], perLine: 3 },
  { centre: [S - Q, S - 24], number: [S - Q, S - Q + 26], perLine: 3 },
  { centre: [S - 26, S - Q], number: [S - Q + 24, S - Q + 4], perLine: 1 },
  { centre: [S - Q, H], number: [H + 22, H + 4], perLine: 3 },
  { centre: [S - 26, Q], number: [S - Q + 24, Q + 2], perLine: 1 },
  { centre: [S - Q, 24], number: [S - Q, Q - 22], perLine: 3 },
];

/**
 * North Indian (diamond) chart: houses are fixed, signs move. The top diamond
 * is the ascendant; each house shows its sign number and the grahas in it.
 * Theme colours on screen, fixed colours in the PDF (see `paint`).
 */
export function NorthIndianChart({ lagnaRashi, placements, short, marks, label, palette, className }: ChartProps) {
  const groups = bySign(placements);
  const surface = paint(palette, "surface");
  const line = paint(palette, "line");
  const muted = paint(palette, "muted");
  const accent = paint(palette, "accent");
  const text = paint(palette, "text");

  return (
    <svg viewBox={`-2 -2 ${S + 4} ${S + 4}`} role="img" aria-label={label} className={cn("text-fg", className)}>
      <rect x={0} y={0} width={S} height={S} rx={6} fill={surface.color} className={surface.className} />
      <path
        d={`M0 0L${S} ${S}M${S} 0L0 ${S}M${H} 0L${S} ${H}L${H} ${S}L0 ${H}Z`}
        fill="none"
        stroke={line.color}
        strokeWidth={1.2}
        className={line.className}
      />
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
      {HOUSES.map((house, index) => {
        const rashi = (lagnaRashi + index) % 12;
        const grahas = groups.get(rashi) ?? [];
        const rows = lines(grahas, house.perLine);
        const lineHeight = 14;
        const top = house.centre[1] - ((rows.length - 1) * lineHeight) / 2 + 4;
        return (
          <g key={index}>
            <text
              x={house.number[0]}
              y={house.number[1]}
              textAnchor="middle"
              fontSize={10}
              fill={muted.color}
              className={muted.className}
            >
              {rashi + 1}
            </text>
            {index === 0 ? (
              <text
                x={H}
                y={20}
                textAnchor="middle"
                fontSize={10}
                fill={accent.color}
                className={cn("font-semibold", accent.className)}
              >
                {marks.lagna}
              </text>
            ) : null}
            {rows.map((row, rowIndex) => (
              <text
                key={rowIndex}
                x={house.centre[0]}
                y={top + rowIndex * lineHeight}
                textAnchor="middle"
                fontSize={12}
                fill={text.color}
                className={cn("font-medium", text.className)}
              >
                {row.map((graha, i) => {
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
