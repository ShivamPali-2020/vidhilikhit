import { describe, expect, it } from "vitest";
import { attachmentName, attachmentProblem, CAMPAIGN_FILES_MAX_BYTES, CAMPAIGN_FILES_MAX_COUNT, NOTE_FILES_MAX_BYTES, NOTE_FILES_MAX_COUNT, sizeLabel, storageName } from "./attachments";

const pdf = (name: string, size: number) => ({ name, type: "application/pdf", size });

describe("attachmentProblem: what fits in one notes email", () => {
  it("takes PDFs, pictures and text up to the limits", () => {
    expect(attachmentProblem([])).toBeNull();
    expect(
      attachmentProblem([pdf("a.pdf", 1000), { name: "b.jpg", type: "image/jpeg", size: 10 }, { name: "c.png", type: "image/png", size: 10 }, { name: "d.txt", type: "text/plain", size: 10 }]),
    ).toBeNull();
    expect(attachmentProblem(Array.from({ length: NOTE_FILES_MAX_COUNT }, (_, at) => pdf(`${at}.pdf`, 1)))).toBeNull();
    expect(attachmentProblem([pdf("all.pdf", NOTE_FILES_MAX_BYTES)])).toBeNull();
  });

  it("names a file of another kind", () => {
    expect(attachmentProblem([pdf("a.pdf", 1), { name: "notes.docx", type: "application/msword", size: 1 }])).toEqual({ kind: "type", name: "notes.docx" });
    expect(attachmentProblem([{ name: "photo.webp", type: "image/webp", size: 1 }])).toEqual({ kind: "type", name: "photo.webp" });
    expect(attachmentProblem([{ name: "mystery", type: "", size: 1 }])).toEqual({ kind: "type", name: "mystery" });
  });

  it("refuses too many files, or too much together", () => {
    expect(attachmentProblem(Array.from({ length: NOTE_FILES_MAX_COUNT + 1 }, (_, at) => pdf(`${at}.pdf`, 1)))).toEqual({ kind: "count" });
    expect(attachmentProblem([pdf("a.pdf", NOTE_FILES_MAX_BYTES), pdf("b.pdf", 1)])).toEqual({ kind: "size" });
  });
});

describe("attachmentName", () => {
  it("keeps the name, without folders, control characters or quotes", () => {
    expect(attachmentName("Asha chart.pdf")).toBe("Asha chart.pdf");
    expect(attachmentName("C:\\Users\\Siddhesh\\remedies.pdf")).toBe("remedies.pdf");
    expect(attachmentName("../../\u0007\"Asha\".pdf")).toBe("Asha.pdf");
    expect(attachmentName("कुंडली.pdf")).toBe("कुंडली.pdf");
    expect(attachmentName("   ")).toBe("file");
  });

  it("shortens a long name to 120 characters, keeping the extension", () => {
    const long = `${"a".repeat(200)}.pdf`;
    expect(attachmentName(long)).toHaveLength(120);
    expect(attachmentName(long).endsWith(".pdf")).toBe(true);
  });
});

describe("sizeLabel", () => {
  it("reads in KB and MB", () => {
    expect(sizeLabel(10)).toBe("1 KB");
    expect(sizeLabel(320 * 1024)).toBe("320 KB");
    expect(sizeLabel(2.4 * 1024 * 1024)).toBe("2.4 MB");
    expect(sizeLabel(15 * 1024 * 1024)).toBe("15 MB");
  });
});

describe("a campaign's files", () => {
  const limits = { maxBytes: CAMPAIGN_FILES_MAX_BYTES, maxCount: CAMPAIGN_FILES_MAX_COUNT };

  it("are fewer and smaller than a notes email's (every subscriber's email carries them)", () => {
    expect(attachmentProblem(Array.from({ length: 5 }, (_, at) => pdf(`${at}.pdf`, 1)), limits)).toBeNull();
    expect(attachmentProblem(Array.from({ length: 6 }, (_, at) => pdf(`${at}.pdf`, 1)), limits)).toEqual({ kind: "count" });
    expect(attachmentProblem([pdf("big.pdf", 11 * 1024 * 1024)], limits)).toEqual({ kind: "size" });
  });

  it("are stored under a name Storage takes, keeping the extension (the client still sees the real name)", () => {
    expect(storageName("Diwali offer 2026.pdf")).toBe("Diwali-offer-2026.pdf");
    expect(storageName("दिवाळी ऑफर.PDF")).toMatch(/\.pdf$/);
    expect(storageName("दिवाळी ऑफर.PDF")).toMatch(/^[\w-]+\.pdf$/);
    expect(storageName("../../x.txt")).toBe("x.txt");
  });
});
