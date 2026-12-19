/**
 * The Marketing page's branded QR codes (docs/dashboard/marketing.md):
 * Vidhilikhit's indigo, rounded dots, and the gold logo in the middle. High
 * error correction (H, about 30% can be covered), so the logo never stops it
 * scanning. The modules come from `qrcode-generator` (MIT), loaded only when
 * a QR is shown; the drawing is ours.
 */

/** A QR's modules: `size` × `size`, dark or light. */
export type QrMatrix = { size: number; dark: (row: number, col: number) => boolean };

/**
 * The QR for `text`, with high error correction by default (room for the
 * logo); `M` (about 15%) keeps a code without a logo less dense, as on a
 * PDF's last page.
 */
export const qrMatrix = async (text: string, level: "M" | "H" = "H"): Promise<QrMatrix> => {
  const { default: qrcode } = await import("qrcode-generator");
  const qr = qrcode(0, level);
  qr.addData(text);
  qr.make();
  return { size: qr.getModuleCount(), dark: (row, col) => qr.isDark(row, col) };
};

export type QrStyle = {
  /** The dots and eyes, and the background. */
  dark: string;
  light: string;
  /** The ring around the logo. */
  accent: string;
  /** The logo, as a data URL (an image inside an SVG drawn to a canvas must be one), or null for none. */
  logo: string | null;
};

/** Light modules around the code, as QR readers expect. */
const QUIET = 3;

/** The square in the middle left for the logo: about a fifth of the code, odd so it's centred. */
export const logoHole = (size: number): { start: number; span: number } => {
  const span = Math.max(5, Math.round(size * 0.22) | 1);
  return { start: Math.floor((size - span) / 2), span };
};

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * The QR as SVG: rounded dots, rounded eyes, and with a logo, a light
 * rounded square in the middle holding it inside a thin ring.
 */
export const qrSvg = (matrix: QrMatrix, style: QrStyle): string => {
  const { size } = matrix;
  const full = size + QUIET * 2;
  const eyes: [number, number][] = [
    [0, 0],
    [0, size - 7],
    [size - 7, 0],
  ];
  const inEye = (row: number, col: number) => eyes.some(([top, left]) => row >= top && row < top + 7 && col >= left && col < left + 7);
  const hole = logoHole(size);
  const inHole = (row: number, col: number) => style.logo !== null && row >= hole.start && row < hole.start + hole.span && col >= hole.start && col < hole.start + hole.span;

  const dots: string[] = [];
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (!matrix.dark(row, col) || inEye(row, col) || inHole(row, col)) continue;
      dots.push(`<circle cx="${col + QUIET + 0.5}" cy="${row + QUIET + 0.5}" r="0.46"/>`);
    }
  }
  const eyeShapes = eyes
    .map(([top, left]) => {
      const x = left + QUIET;
      const y = top + QUIET;
      return `<rect x="${x}" y="${y}" width="7" height="7" rx="2.2" fill="${style.dark}"/><rect x="${x + 1}" y="${y + 1}" width="5" height="5" rx="1.5" fill="${style.light}"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3" rx="0.9" fill="${style.dark}"/>`;
    })
    .join("");
  const logo =
    style.logo === null
      ? ""
      : (() => {
          const x = hole.start + QUIET;
          const inset = round(hole.span * 0.14);
          return `<rect x="${x + 0.3}" y="${x + 0.3}" width="${hole.span - 0.6}" height="${hole.span - 0.6}" rx="${round(hole.span * 0.26)}" fill="${style.light}" stroke="${style.accent}" stroke-width="0.35"/><image href="${style.logo}" x="${round(x + inset)}" y="${round(x + inset)}" width="${round(hole.span - inset * 2)}" height="${round(hole.span - inset * 2)}"/>`;
        })();
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${full} ${full}" shape-rendering="geometricPrecision"><rect width="${full}" height="${full}" rx="${round(full * 0.06)}" fill="${style.light}"/><g fill="${style.dark}">${dots.join("")}</g>${eyeShapes}${logo}</svg>`;
};

/** A picture loaded (for a canvas). */
const imageFrom = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("image not drawn"));
    image.src = src;
  });

/** An SVG as a data URL. */
export const svgDataUrl = (svg: string): string => {
  let binary = "";
  for (const byte of new TextEncoder().encode(svg)) binary += String.fromCharCode(byte);
  return `data:image/svg+xml;base64,${btoa(binary)}`;
};

/** An SVG drawn as an image (for a canvas). */
const imageOf = (svg: string): Promise<HTMLImageElement> => imageFrom(svgDataUrl(svg));

/** The gold logo as a data URL, for the middle of a QR (from the website's own file). */
export const loadLogo = async (path: string): Promise<string | null> => {
  try {
    const response = await fetch(path);
    return response.ok ? svgDataUrl(await response.text()) : null;
  } catch {
    return null;
  }
};

const blobOf = (canvas: HTMLCanvasElement): Promise<Blob> =>
  new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("no picture"))), "image/png"));

/** The QR alone as a PNG, `pixels` wide. */
export const qrPng = async (svg: string, pixels = 1024): Promise<Blob> => {
  const canvas = document.createElement("canvas");
  canvas.width = pixels;
  canvas.height = pixels;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no canvas");
  context.drawImage(await imageOf(svg), 0, 0, pixels, pixels);
  return blobOf(canvas);
};

export type PrintCardWords = { title: string; subtitle: string; site: string; name: string };
export type PrintCardStyle = { indigo: string; gold: string; ivory: string; logo: string | null; displayFont: string; bodyFont: string };

/**
 * A print card as a PNG (1200 × 1600, for posters, visiting cards and the
 * desk): the logo, "Scan to book a consultation", the QR on a light card,
 * the website, and the link's name small at the bottom.
 */
export const printCardPng = async (svg: string, words: PrintCardWords, style: PrintCardStyle): Promise<Blob> => {
  const width = 1200;
  const height = 1600;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no canvas");

  context.fillStyle = style.indigo;
  context.fillRect(0, 0, width, height);
  const glow = context.createRadialGradient(width / 2, 0, 40, width / 2, 0, 900);
  glow.addColorStop(0, "rgba(246, 172, 11, 0.32)");
  glow.addColorStop(1, "rgba(22, 0, 59, 0)");
  context.fillStyle = glow;
  context.fillRect(0, 0, width, height);

  if (style.logo) context.drawImage(await imageFrom(style.logo), width / 2 - 70, 90, 140, 140);
  context.textAlign = "center";
  context.fillStyle = style.gold;
  context.font = `700 30px ${style.displayFont}`;
  context.fillText("VIDHILIKHIT", width / 2, 290);
  context.fillStyle = style.ivory;
  context.font = `600 64px ${style.displayFont}`;
  context.fillText(words.title, width / 2, 400, width - 120);
  context.font = `400 34px ${style.bodyFont}`;
  context.fillStyle = "rgba(255, 251, 242, 0.78)";
  context.fillText(words.subtitle, width / 2, 460, width - 120);

  const card = 780;
  const left = (width - card) / 2;
  const top = 530;
  context.fillStyle = style.ivory;
  context.beginPath();
  context.roundRect(left, top, card, card, 56);
  context.fill();
  context.drawImage(await imageOf(svg), left + 50, top + 50, card - 100, card - 100);

  context.fillStyle = style.gold;
  context.font = `700 46px ${style.bodyFont}`;
  context.fillText(words.site, width / 2, top + card + 110, width - 120);
  context.fillStyle = "rgba(255, 251, 242, 0.55)";
  context.font = `400 26px ${style.bodyFont}`;
  context.fillText(words.name, width / 2, top + card + 170, width - 120);
  return blobOf(canvas);
};

/** Saves a file from the browser. */
export const download = (blob: Blob, filename: string): void => {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/** A file name from a link's name: "qr-instagram-bio.png". */
export const fileNameOf = (name: string, kind: "qr" | "card"): string => `${kind === "qr" ? "qr" : "qr-card"}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "link"}.png`;
