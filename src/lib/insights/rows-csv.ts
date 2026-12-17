import type { BookingRowItem, ClientRowItem, InterestedRowItem, MoneyRowItem, PersonRowItem, RecentVisitorRowItem, RowsList, ToolPersonRowItem, VisitRowItem } from "@/types";
import type { CsvCell } from "./csv";

/**
 * Download CSV for each list a number opens (Insights → every number opens
 * its list): the columns in the dashboard's words, dates in India time,
 * amounts in rupees. The team's files have no amount column. Pure, so it's
 * tested.
 */

export type CsvWords = {
  columns: Record<"date" | "session" | "name" | "email" | "phone" | "consultation" | "status" | "how" | "source" | "amount" | "kind" | "way" | "gateway" | "offer" | "landing" | "device" | "city" | "views" | "visits" | "reached" | "signedIn" | "firstBooked" | "lastSeen" | "sessions" | "ahead" | "cameBack" | "subscribed" | "tool" | "did", string>;
  /** A consultation's name from its slug. */
  service: (slug: string | null) => string;
  /** A booking status, how it was booked, a ledger line's kind, a device, how far a visit got: in words. */
  status: (status: string) => string;
  how: (how: string) => string;
  kind: (kind: string) => string;
  device: (device: string) => string;
  reached: (steps: number) => string;
  /** A free tool's name, and what someone did with it ("Downloaded the PDF", "Read Mesh · Weekly"). */
  tool: (tool: string) => string;
  did: (row: ToolPersonRowItem) => string;
  /** An instant as an India date and time, and as an India date. */
  when: (instant: string) => string;
  day: (instant: string) => string;
};

const rupees = (paise: number | null | undefined): CsvCell => (paise === null || paise === undefined ? null : paise / 100);

export const rowsCsv = (list: RowsList | "clients" | "toolPeople" | "toolVisits" | "recentVisitors", rows: readonly unknown[], owner: boolean, words: CsvWords): { head: string[]; rows: CsvCell[][] } => {
  const c = words.columns;
  switch (list) {
    case "money": {
      const items = rows as MoneyRowItem[];
      return {
        head: [c.date, c.name, c.email, c.kind, c.consultation, c.way, c.gateway, c.offer, c.amount],
        rows: items.map((row) => [words.when(row.at), row.name, row.email, words.kind(row.kind), row.service ? words.service(row.service) : row.plan, row.method ?? row.way, row.gateway, row.offer, rupees(row.paise)]),
      };
    }
    case "visits":
    case "toolVisits": {
      const items = rows as VisitRowItem[];
      return {
        head: [c.date, c.source, c.landing, c.device, c.city, c.views, c.reached, c.signedIn],
        rows: items.map((row) => [words.when(row.startedAt), row.source, row.landing, words.device(row.device), row.city, row.views, words.reached(row.steps), row.person?.email ?? null]),
      };
    }
    case "recentVisitors": {
      const items = rows as RecentVisitorRowItem[];
      return {
        head: [c.lastSeen, c.signedIn, c.source, c.device, c.city, c.visits, c.views, c.reached],
        rows: items.map((row) => [words.when(row.lastAt), row.person?.email ?? null, row.source, words.device(row.device), row.city, row.visits, row.views, words.reached(row.steps)]),
      };
    }
    case "signedIn": {
      const items = rows as PersonRowItem[];
      return {
        head: [c.name, c.email, c.phone, c.visits, c.date, c.reached],
        rows: items.map((row) => [row.name, row.email, row.phone, row.visits, words.when(row.lastAt), words.reached(row.steps)]),
      };
    }
    case "clients": {
      const items = rows as ClientRowItem[];
      const date = (instant: string | null) => (instant ? words.day(instant) : null);
      const head = [c.name, c.email, c.phone, c.firstBooked, c.lastSeen, c.sessions, c.ahead, c.cameBack, c.subscribed];
      return {
        head: owner ? [...head, c.amount] : head,
        rows: items.map((row) => {
          const cells: CsvCell[] = [row.name, row.email, row.phone, date(row.firstAt), date(row.lastSeen), row.sessions, date(row.aheadAt), date(row.backAt), row.subscribed ? "✓" : ""];
          return owner ? [...cells, rupees(row.paise)] : cells;
        }),
      };
    }
    case "interested": {
      const items = rows as InterestedRowItem[];
      return {
        head: [c.date, c.name, c.email, c.phone, c.consultation, c.reached],
        rows: items.map((row) => [words.when(row.startedAt), row.name, row.email, row.phone, row.service ? words.service(row.service) : null, words.reached(row.steps)]),
      };
    }
    case "toolPeople": {
      const items = rows as ToolPersonRowItem[];
      return {
        head: [c.date, c.name, c.email, c.phone, c.tool, c.did],
        rows: items.map((row) => [words.when(row.startedAt), row.name, row.email, row.phone, words.tool(row.tool), words.did(row)]),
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
