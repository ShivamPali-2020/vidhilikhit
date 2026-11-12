import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ClientTag } from "@/types";

const { createTagMock, updateEqMock } = vi.hoisted(() => ({
  createTagMock: vi.fn(),
  updateEqMock: vi.fn(),
}));

vi.mock("@/lib/dashboard/client-types-data", () => ({
  createTag: createTagMock,
}));

vi.mock("@/lib/supabase/client", () => ({
  getSupabase: async () => ({
    from: () => ({
      update: () => ({
        eq: updateEqMock,
      }),
    }),
  }),
}));

import { createOrShowBadge, DuplicateBadgeError, updateBadgeWords } from "./badges-data";

describe("updateBadgeWords", () => {
  it("sets English and optional Hindi/Marathi translations", () => {
    const en = updateBadgeWords(null, "VIP", "en", "VIP Patron");
    expect(en).toEqual({ en: "VIP Patron" });
    const hi = updateBadgeWords(en, "VIP", "hi", "वीआईपी");
    expect(hi).toEqual({ en: "VIP Patron", hi: "वीआईपी" });
    const clearedHi = updateBadgeWords(hi, "VIP", "hi", "   ");
    expect(clearedHi).toEqual({ en: "VIP Patron" });
  });
});

describe("createOrShowBadge", () => {
  beforeEach(() => {
    createTagMock.mockReset();
    updateEqMock.mockReset();
    updateEqMock.mockResolvedValue({ error: null });
  });

  it("rejects duplicating an already-shown badge regardless of case", async () => {
    const existing: ClientTag[] = [{ id: "t1", name: "VIP", shown: true, color: "gold", label: { en: "VIP" } }];
    await expect(createOrShowBadge(existing, { name: "vip", color: "amber" })).rejects.toBeInstanceOf(DuplicateBadgeError);
    expect(createTagMock).not.toHaveBeenCalled();
  });

  it("promotes an existing hidden or private tag instead of creating a duplicate", async () => {
    const hidden: ClientTag[] = [{ id: "t2", name: "Family", shown: false, color: "amber", label: null }];
    const result = await createOrShowBadge(hidden, { name: "family", color: "emerald", language: "en" });
    expect(result.promoted).toBe(true);
    expect(result.tag).toMatchObject({ id: "t2", shown: true, color: "emerald", label: { en: "family" } });
    expect(createTagMock).not.toHaveBeenCalled();
    expect(updateEqMock).toHaveBeenCalledWith("id", "t2");
  });

  it("creates a new tag and marks it as a shown badge when new", async () => {
    createTagMock.mockResolvedValue({ id: "t3", name: "Patron" });
    const result = await createOrShowBadge([], { name: "Patron", color: "indigo", language: "hi" });
    expect(result.promoted).toBe(false);
    expect(result.tag).toMatchObject({ id: "t3", shown: true, color: "indigo", label: { en: "Patron", hi: "Patron" } });
    expect(createTagMock).toHaveBeenCalledWith("Patron");
    expect(updateEqMock).toHaveBeenCalledWith("id", "t3");
  });
});

