/** The two people in a Kundli Milan, in the order they are shown. */
export const PEOPLE = ["boy", "girl"] as const;

export type Person = (typeof PEOPLE)[number];

/**
 * One colour per person, so their details are easy to follow from the form
 * (legend dot) to the results (avatar, koota rows): gold for the first,
 * rose for the second. Fixed colours, the same in both themes.
 */
export const PERSON_COLOURS: Record<Person, { dot: string; avatar: string }> = {
  boy: { dot: "bg-brand-gold", avatar: "bg-brand-gold text-brand-indigo" },
  girl: { dot: "bg-rose-400", avatar: "bg-rose-300 text-brand-indigo" },
};
