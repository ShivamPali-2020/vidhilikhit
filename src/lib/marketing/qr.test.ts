import { describe, expect, it } from "vitest";
import { fileNameOf, logoHole, qrMatrix, qrSvg, svgDataUrl, type QrMatrix } from "./qr";

const STYLE = { dark: "#16003B", light: "#FFFBF2", accent: "#F6AC0B", logo: null };

/** A made-up code: every module dark. */
const allDark = (size: number): QrMatrix => ({ size, dark: () => true });

describe("branded QR", () => {
  it("leaves a centred square for the logo, about a fifth of the code", () => {
    expect(logoHole(21)).toEqual({ start: 8, span: 5 });
    expect(logoHole(33)).toEqual({ start: 13, span: 7 });
    const { start, span } = logoHole(57);
    expect(span % 2).toBe(1);
    expect(start * 2 + span).toBe(57);
  });

  it("draws dots for every dark module outside the eyes, and none in the logo's square", () => {
    const size = 25;
    const eyes = 3 * 49;
    const plain = qrSvg(allDark(size), STYLE);
    expect(plain.match(/<circle /g)).toHaveLength(size * size - eyes);
    expect(plain).not.toContain("<image");
    expect(plain).toContain('viewBox="0 0 31 31"');

    const hole = logoHole(size);
    const branded = qrSvg(allDark(size), { ...STYLE, logo: "data:image/svg+xml;base64,AA==" });
    expect(branded.match(/<circle /g)).toHaveLength(size * size - eyes - hole.span * hole.span);
    expect(branded).toContain('<image href="data:image/svg+xml;base64,AA=="');
    expect(branded).toContain(`stroke="${STYLE.accent}"`);
  });

  it("makes a real code with high error correction for a link", async () => {
    const matrix = await qrMatrix("https://vidhilikhit.in/en/?utm_source=instagram&utm_medium=social&utm_content=bio&utm_id=k7m2qd");
    expect(matrix.size).toBeGreaterThanOrEqual(21);
    expect((matrix.size - 17) % 4).toBe(0);
    // The finder pattern's corner is always dark, its inner ring light.
    expect(matrix.dark(0, 0)).toBe(true);
    expect(matrix.dark(1, 1)).toBe(false);
    expect(qrSvg(matrix, STYLE)).toMatch(/^<svg /);
  });

  it("makes a less dense code with medium error correction (a PDF's last page)", async () => {
    const link = "https://wa.me/918329559951?text=Namaste!%20I%20have%20a%20question%20about%20my%20Kundli%20PDF.%0AWebsite%20code%3A%20VL-7K2QM8";
    const [medium, high] = await Promise.all([qrMatrix(link, "M"), qrMatrix(link)]);
    expect(medium.size).toBeLessThan(high.size);
    expect(medium.size).toBeLessThanOrEqual(49);
  });

  it("names the downloads after the link and encodes the SVG as a data URL", () => {
    expect(fileNameOf("Instagram story · Diwali 2026", "qr")).toBe("qr-instagram-story-diwali-2026.png");
    expect(fileNameOf("दिवाली", "card")).toBe("qr-card-link.png");
    const url = svgDataUrl("<svg>₹</svg>");
    expect(url.startsWith("data:image/svg+xml;base64,")).toBe(true);
    expect(new TextDecoder().decode(Uint8Array.from(atob(url.split(",")[1]!), (char) => char.charCodeAt(0)))).toBe("<svg>₹</svg>");
  });
});
