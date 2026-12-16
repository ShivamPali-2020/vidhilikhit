import { describe, expect, it } from "vitest";
import { csvCell, csvName, toCsv } from "./csv";

describe("Download CSV", () => {
  it("leaves plain cells alone, and quotes commas, quotes and line breaks", () => {
    expect(csvCell("Career consultation")).toBe("Career consultation");
    expect(csvCell("Joshi, Siddhesh")).toBe('"Joshi, Siddhesh"');
    expect(csvCell('He said "yes"')).toBe('"He said ""yes"""');
    expect(csvCell("two\nlines")).toBe('"two\nlines"');
  });

  it("keeps numbers as numbers and empty cells empty", () => {
    expect(csvCell(1500)).toBe("1500");
    expect(csvCell(-500)).toBe("-500");
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
    expect(csvCell(Number.NaN)).toBe("");
  });

  it("never lets a typed name run as a formula in Excel", () => {
    expect(csvCell("=HYPERLINK(\"http://x\")")).toBe("\"'=HYPERLINK(\"\"http://x\"\")\"");
    expect(csvCell("+91 98765")).toBe("'+91 98765");
    expect(csvCell("-1")).toBe("'-1");
    expect(csvCell("@sum")).toBe("'@sum");
  });

  it("makes a file Excel opens with ₹ and Devanagari intact", () => {
    const file = toCsv(["Name", "Paid"], [["रमेश", 1500], ["Asha, K", null]]);
    expect(file.startsWith("\uFEFF")).toBe(true);
    expect(file).toBe('\uFEFFName,Paid\r\nरमेश,1500\r\n"Asha, K",\r\n');
  });

  it("names the file from the list and the day", () => {
    expect(csvName("Bookings · This month", "2026-12-16")).toBe("bookings-this-month-2026-12-16.csv");
    expect(csvName("मासिक बुकिंग", "2026-12-16")).toBe("मासिक-बुकिंग-2026-12-16.csv");
    expect(csvName("···", "2026-12-16")).toBe("insights-2026-12-16.csv");
  });
});
