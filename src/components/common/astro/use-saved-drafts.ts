"use client";

import { useState } from "react";
import { emptyBirth, type BirthDraft } from "./BirthFields";
import { clearDrafts, isEmptyDraft, loadDrafts, saveDrafts } from "./saved-birth";

/** Where each form is remembered (`localStorage`). Kundli, Manglik and the Quick Kundli card share one entry: your own details. */
export const SAVED_KEYS = { self: "vl-birth-details", milan: "vl-milan-details" } as const;

/** The one person in the Kundli and Manglik forms. */
export const SELF = ["self"] as const;

const blank = <Person extends string>(people: readonly Person[]) =>
  Object.fromEntries(people.map((person) => [person, emptyBirth()])) as Record<Person, BirthDraft>;

/**
 * A tool form's drafts, remembered on this device so the visitor can come
 * back and edit them. The visitor's own edits are saved as they type;
 * details from a shared link are only shown (`show`), never saved over
 * theirs. `restore` refills the form from what was saved — call it after
 * mount, when there is no shared link — and `clear` forgets everything.
 */
export function useSavedDrafts<Person extends string>(key: string, people: readonly Person[]) {
  const [drafts, setDrafts] = useState(() => blank(people));
  const [restored, setRestored] = useState(false);

  const edit = (person: Person, value: BirthDraft) => {
    const next = { ...drafts, [person]: value };
    setDrafts(next);
    saveDrafts(key, next);
  };

  const show = (next: Record<Person, BirthDraft>) => setDrafts(next);

  /** Fills the form from this device; false when nothing was saved. */
  const restore = (): boolean => {
    const saved = loadDrafts(key, people);
    if (!saved) return false;
    setDrafts(saved);
    setRestored(true);
    return true;
  };

  const clear = () => {
    setDrafts(blank(people));
    setRestored(false);
    clearDrafts(key);
  };

  const hasDetails = !people.every((person) => isEmptyDraft(drafts[person]));

  return { drafts, edit, show, restore, clear, restored, hasDetails };
}
