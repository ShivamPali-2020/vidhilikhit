import { cn } from "@/lib/utils/cn";
import type { UiDictionary } from "@/types";
import type { PlanetRow } from "./kundli-view";

type PlanetTableProps = {
  rows: PlanetRow[];
  labels: UiDictionary["tools"]["kundli"];
  /** Tighter rows for the PDF report. */
  dense?: boolean;
  className?: string;
};

/** Lagna and grahas: sign, degree, nakshatra and pada, house and notes. Scrolls sideways on narrow phones. */
export function PlanetTable({ rows, labels, dense, className }: PlanetTableProps) {
  const cell = dense ? "px-3 py-1.5" : "px-4 py-3";
  return (
    <div className={cn("overflow-x-auto rounded-2xl border border-border", className)}>
      <table className="w-full min-w-[34rem] border-collapse text-left text-sm">
        <thead className="bg-subtle text-xs uppercase tracking-wide text-muted [:lang(hi)_&]:normal-case [:lang(mr)_&]:normal-case">
          <tr>
            <th scope="col" className={cell}>
              {labels.planet}
            </th>
            <th scope="col" className={cell}>
              {labels.sign}
            </th>
            <th scope="col" className={cell}>
              {labels.degree}
            </th>
            <th scope="col" className={cell}>
              {labels.nakshatraShort}
            </th>
            <th scope="col" className={cn(cell, "text-center")}>
              {labels.house}
            </th>
            <th scope="col" className={cell}>
              {labels.status}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-t border-border/70">
              <th scope="row" className={cn(cell, "font-semibold text-fg")}>
                {row.name}
              </th>
              <td className={cell}>{row.sign}</td>
              <td className={cn(cell, "tabular-nums")}>{row.degree}</td>
              <td className={cell}>{row.nakshatra}</td>
              <td className={cn(cell, "text-center tabular-nums")}>{row.house}</td>
              <td className={cn(cell, "text-muted")}>{row.notes.join(", ")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
