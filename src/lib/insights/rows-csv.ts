import type { BookingRowItem, InterestedRowItem, MoneyRowItem, PersonRowItem, RowsList, VisitRowItem } from "@/types";
import type { CsvCell } from "./csv";

/**
 * Download CSV for each list a number opens (Insights → every number opens
 * its list): the columns in the dashboard's words, dates in India time,
 * amounts in rupees. The team's files have no amount column. Pure, so it's
 * tested.
 */

export type CsvWords = {
  columns: Record<"date" | "session" | "name" | "email" | "phone" | "consultation" | "status" | "how" | "source" | "amount" | "kind" | "way" | "gateway" | "offer" | "landing" | "device" | "city" | "views" | "visits" | "reached" | "signedIn", string>;
  /** A consultation's name from its slug. */
  service: (slug: string | null) => string;
  /** A booking status, how it was booked, a ledger line's kind, a device, how far a visit got: in words. */
  status: (status: string) => string;
  how: (how: string) => string;
  kind: (kind: string) => string;
  device: (device: string) => string;
  reached: (steps: number) => string;
  /** An instant as an India date and time. */
  when: (instant: string) => string;
};

const rupees = (paise: number | null | undefined): CsvCell => (paise === null || paise === undefined ? null : paise / 100);

export const rowsCsv = (list: RowsList, rows: readonly unknown[], owner: boolean, words: CsvWords): { head: string[]; rows: CsvCell[][] } => {
  const c = words.columns;
  switch (list) {
    case "money": {
      const items = rows as MoneyRowItem[];
      return {
        head: [c.date, c.name, c.email, c.kind, c.consultation, c.way, c.gateway, c.offer, c.amount],
        rows: items.map((row) => [words.when(row.at), row.name, row.email, words.kind(row.kind), row.service ? words.service(row.service) : row.plan, row.method ?? row.way, row.gateway, row.offer, rupees(row.paise)]),
      };
    }
    case "visits": {
      const items = rows as VisitRowItem[];
      return {
        head: [c.date, c.source, c.landing, c.device, c.city, c.views, c.reached, c.signedIn],
        rows: items.map((row) => [words.when(row.startedAt), row.source, row.landing, words.device(row.device), row.city, row.views, words.reached(row.steps), row.person?.email ?? null]),
      };
    }
    case "signedIn": {
      const items = rows as PersonRowItem[];
      return {
        head: [c.name, c.email, c.phone, c.visits, c.date, c.reached],
        rows: items.map((row) => [row.name, row.email, row.phone, row.visits, words.when(row.lastAt), words.reached(row.steps)]),
      };
    }
    case "interested": {
      const items = rows as InterestedRowItem[];
      return {
        head: [c.date, c.name, c.email, c.phone, c.consultation, c.reached],
        rows: items.map((row) => [words.when(row.startedAt), row.name, row.email, row.phone, row.service ? words.service(row.service) : null, words.reached(row.steps)]),
      };
    }
    default: {
      const items = rows as BookingRowItem[];
      const head = [c.date, c.session, c.name, c.email, c.consultation, c.status, c.how, c.source];
      return {
        head: owner ? [...head, c.amount] : head,
        rows: items.map((row) => {
          const cells: CsvCell[] = [words.when(row.createdAt), words.when(row.startsAt), row.name, row.email, words.service(row.service), words.status(row.status), words.how(row.how), row.source];
          return owner ? [...cells, rupees(row.paise)] : cells;
        }),
      };
    }
  }
};
