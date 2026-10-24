import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Joins Tailwind class names, dropping falsy values and letting later classes
 * win over conflicting earlier ones (`cn("px-2", "px-4")` → `"px-4"`).
 */
export const cn = (...inputs: ClassValue[]): string => twMerge(clsx(inputs));
