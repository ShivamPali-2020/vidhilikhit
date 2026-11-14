import { fillTemplate } from "@/lib/format";
import type { PlanLabels, PlanLine, PlanValidity } from "@/types";

/** "6 months", "1 month", "30 days" in the card's language. */
export const planValidityText = (validity: PlanValidity, labels: PlanLabels): string => {
  const words = labels.validity;
  if (validity.unit === "months") return validity.count === 1 ? words.month : fillTemplate(words.months, { count: validity.count });
  return validity.count === 1 ? words.day : fillTemplate(words.days, { count: validity.count });
};

/** "5 × Birth Chart Reading", or a pool: "3 of any: Career, Prasna" (names in the card's language). */
export const planLineText = (line: Pick<PlanLine, "credits" | "services">, names: Record<string, string>, labels: PlanLabels): string => {
  const services = line.services.map((slug) => names[slug] ?? slug);
  return line.services.length > 1
    ? fillTemplate(labels.pool, { count: line.credits, services: services.join(", ") })
    : fillTemplate(labels.line, { count: line.credits, service: services[0] ?? "" });
};

/** "10 consultations", or "1 consultation". */
export const planCountText = (count: number, labels: PlanLabels): string => (count === 1 ? labels.one : fillTemplate(labels.consultations, { count }));
