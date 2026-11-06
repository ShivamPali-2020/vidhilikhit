import { getSupabase } from "@/lib/supabase/client";
import type { ClientRow, ListPage, PickablePerson } from "@/types";
import { PAGE_SIZE, totalOf } from "./paging";

/**
 * The Clients page and the client searches, a page at a time from the
 * database (`dashboard_clients()`, `dashboard_people()`): everyone who booked
 * with their sums, Loyal and tags, searched, filtered and sorted there.
 * Money and email answers come back for owners only. Every function throws
 * on an error.
 */

export type ClientSort = "recent" | "paid" | "sessions";
/** Owners: everyone, those who said yes, or everyone else. */
export type ClientAnswerFilter = "all" | "subscribed" | "unsubscribed";

export type ClientFilters = {
  query?: string;
  sort?: ClientSort;
  answer?: ClientAnswerFilter;
  /** "" for every type, "loyal", or a tag's id. */
  type?: string;
};

/** A page of clients with the filters, and how many match. */
export const loadClientsPage = async (filters: ClientFilters, offset = 0, limit = PAGE_SIZE): Promise<ListPage<ClientRow>> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("dashboard_clients", {
    p_query: filters.query?.trim() || null,
    p_sort: filters.sort ?? "recent",
    p_answer: filters.answer ?? "all",
    p_type: filters.type || null,
    p_limit: limit,
    p_offset: offset,
  });
  if (error) throw error;
  const rows = data ?? [];
  return {
    total: totalOf(rows),
    rows: rows.map((row) => ({
      email: row.email,
      name: row.name,
      phone: row.phone,
      locale: row.locale,
      bookings: row.bookings,
      sessions: row.sessions,
      upcoming: row.upcoming,
      lastSession: row.last_session,
      firstBooked: row.first_booked,
      paidPaise: row.paid_paise === null ? null : Number(row.paid_paise),
      services: [...new Set(row.services)],
      answer: row.answer,
      loyal: row.loyal,
      loyalByOwner: row.loyal_by_owner,
      tagIds: row.tag_ids ?? [],
    })),
  };
};

export type PeopleFilters = {
  query?: string;
  /** Just these emails (those already picked). */
  only?: readonly string[] | null;
  /** Mark who is in this tag; with `inTagOnly`, just them. */
  tag?: string | null;
  inTagOnly?: boolean;
};

/** A page of everyone who could be picked (owners), by name; with how many match and how many there are in all (and the tag's size). */
export const loadPeople = async (
  filters: PeopleFilters,
  offset = 0,
  limit = PAGE_SIZE,
): Promise<ListPage<PickablePerson> & { everyone: number; tagSize: number }> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("dashboard_people", {
    p_query: filters.query?.trim() || null,
    p_only: filters.only ? [...filters.only] : null,
    p_tag: filters.tag ?? null,
    p_in_tag_only: filters.inTagOnly ?? false,
    p_limit: limit,
    p_offset: offset,
  });
  if (error) throw error;
  const rows = data ?? [];
  return {
    rows: rows.map((row) => ({ email: row.email, name: row.name, answer: row.answer, inTag: row.in_tag })),
    total: totalOf(rows),
    everyone: Number(rows[0]?.everyone ?? 0),
    tagSize: Number(rows[0]?.tag_size ?? 0),
  };
};

/** Every email matching a search (up to 5,000), leaving out those who said no unless `skipSaidNo` is false: a picker's "Choose all". */
export const loadPeopleEmails = async (query: string, skipSaidNo: boolean): Promise<string[]> => {
  const supabase = await getSupabase();
  const { data, error } = await supabase.rpc("dashboard_people_emails", { p_query: query.trim() || null, p_skip_said_no: skipSaidNo });
  if (error) throw error;
  return data ?? [];
};
