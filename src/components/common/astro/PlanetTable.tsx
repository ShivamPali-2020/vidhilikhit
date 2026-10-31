import { cn } from "@/lib/utils/cn";
import type { UiDictionary } from "@/types";
import { GRAHA_DOTS } from "./graha-colours";
import type { PlanetRow } from "./kundli-view";

type PlanetTableProps = {
  rows: PlanetRow[];
  labels: UiDictionary["tools"]["kundli"];
  /** Tighter rows for the PDF report (always the table, whatever the screen). */
  dense?: boolean;
  className?: string;
};

/** The graha's colour dot (the ascendant gets a gold ring). */
const Dot = ({ id }: { id: PlanetRow["id"] }) => (
  <span aria-hidden className={cn("inline-block size-2.5 shrink-0 rounded-full", GRAHA_DOTS[id])} />
);

/**
 * Lagna and grahas: sign, degree, nakshatra and pada, house and notes, each
 * graha marked with its traditional colour. A table from `md` up (and in the
 * PDF); on phones a card per graha, so nothing scrolls sideways.
 */
export function PlanetTable({ rows, labels, dense, className }: PlanetTableProps) {
  const cell = dense ? "px-3 py-1.5" : "px-4 py-3";
  const table = (
    <div className={cn("overflow-x-auto rounded-2xl border border-border", !dense && "hidden md:block", className)}>
      <table className="w-full border-collapse text-left text-sm">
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
                <span className="inline-flex items-center gap-2.5">
                  <Dot id={row.id} />
                  {row.name}
                </span>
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
  if (dense) return table;

  return (
    <>
      <ul className={cn("grid gap-2 md:hidden", className)}>
        {rows.map((row) => (
          <li key={row.id} className="rounded-2xl border border-border bg-bg/60 px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <p className="flex min-w-0 items-center gap-2.5 font-semibold text-fg">
                <Dot id={row.id} />
                <span className="truncate">{row.name}</span>
              </p>
              <span className="shrink-0 rounded-full bg-subtle px-2.5 py-0.5 text-xs font-medium tabular-nums text-muted">
                {labels.house} {row.house}
              </span>
            </div>
            <p className="mt-1 pl-5 text-sm text-fg">
              {row.sign} <span className="tabular-nums text-muted">· {row.degree}</span>
            </p>
            <p className="pl-5 text-sm text-muted">
              <span className="sr-only">{labels.nakshatraShort}: </span>
              {row.nakshatra}
            </p>
            {row.notes.length > 0 ? (
              <ul className="mt-2 flex flex-wrap gap-1.5 pl-5">
                {row.notes.map((note) => (
                  <li key={note} className="rounded-full bg-accent/15 px-2 py-0.5 text-xs font-medium text-accent-ink">
                    {note}
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ul>
      {table}
    </>
  );
}
