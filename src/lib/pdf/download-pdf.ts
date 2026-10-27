/**
 * Saves report pages (A4-sized DOM nodes) as a PDF. Each page is drawn to an
 * image by the browser itself (`html-to-image`), so Hindi and Marathi text is
 * shaped exactly as on screen — PDF libraries break Devanagari conjuncts.
 * Both libraries load only when someone actually downloads.
 */

import { siteConfig } from "@/config/site.config";

/** A4 at 96 CSS pixels per inch. Report pages are laid out at this size. */
export const A4_PX = { width: 794, height: 1123 } as const;

/** Saves a file through a temporary link (works on phones too; iPhones show their download prompt). */
const saveFile = (file: File) => {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  // Give slow phones time to start the download before the address is released.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

/**
 * Draws the pages, saves the PDF and returns it as a file (so the page can
 * also offer to send it, e.g. on WhatsApp). `title` goes into the PDF's
 * properties, which phones show in their file viewers.
 */
export const downloadPdf = async (pages: HTMLElement[], fileName: string, title: string): Promise<File> => {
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
  pdf.setProperties({ title, author: `${siteConfig.name} by ${siteConfig.practice}`, creator: siteConfig.name });
  const file = new File([pdf.output("blob")], fileName, { type: "application/pdf" });
  saveFile(file);
  return file;
};

/**
 * "Asha Patil" → "asha-patil" for file names (keeps Devanagari letters).
 * Callers start names with "vidhilikhit-", so the file is easy to find in Downloads.
 */
export const fileSlug = (text: string): string =>
  text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "") || "vidhilikhit";
