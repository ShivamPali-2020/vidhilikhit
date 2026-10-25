/**
 * Saves report pages (A4-sized DOM nodes) as a PDF. Each page is drawn to an
 * image by the browser itself (`html-to-image`), so Hindi and Marathi text is
 * shaped exactly as on screen — PDF libraries break Devanagari conjuncts.
 * Both libraries load only when someone actually downloads.
 */

/** A4 at 96 CSS pixels per inch. Report pages are laid out at this size. */
export const A4_PX = { width: 794, height: 1123 } as const;

export const downloadPdf = async (pages: HTMLElement[], fileName: string): Promise<void> => {
  const [{ toJpeg }, { jsPDF }] = await Promise.all([import("html-to-image"), import("jspdf")]);
  await document.fonts.ready;
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const options = {
    quality: 0.92,
    pixelRatio: 2,
    width: A4_PX.width,
    height: A4_PX.height,
    backgroundColor: "#FFFBF2",
  };
  for (const [index, page] of pages.entries()) {
    // Safari sometimes paints fonts and images only on the second pass; the first call warms its cache.
    if (index === 0) await toJpeg(page, options);
    const image = await toJpeg(page, options);
    if (index > 0) pdf.addPage();
    pdf.addImage(image, "JPEG", 0, 0, 210, 297);
  }
  pdf.save(fileName);
};

/** "Asha Patil" → "asha-patil" for file names (keeps Devanagari letters). */
export const fileSlug = (text: string): string =>
  text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "") || "vidhilikhit";
