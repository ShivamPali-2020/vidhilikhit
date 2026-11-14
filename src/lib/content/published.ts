import published from "@/generated/published.json";

/**
 * What's live from the dashboard: each published document's changes, fetched
 * from Supabase before the build (`scripts/content.mjs`). Server code only -
 * the file holds every document, so client code would carry all of it.
 * Empty in tests and when building from the seed.
 */
const documents = published as Record<string, unknown>;

/** The published changes for one document key (`site`, `services`, `services:hi`, `layout:home`…), or undefined. */
export const publishedChanges = (key: string): unknown => documents[key];
