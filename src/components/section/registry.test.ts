import { describe, expect, it } from "vitest";
import type { SectionType } from "@/types";
import { sectionRegistry } from "./registry";
import { sectionSchemas } from "./schemas";

describe("section schemas", () => {
  it("are the registry's own, for every section type", () => {
    expect(Object.keys(sectionSchemas).sort()).toEqual(Object.keys(sectionRegistry).sort());
    for (const type of Object.keys(sectionRegistry) as SectionType[]) expect(sectionSchemas[type]).toBe(sectionRegistry[type].schema);
  });
});
