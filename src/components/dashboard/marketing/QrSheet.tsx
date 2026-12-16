"use client";

import { Download, Printer, QrCode } from "lucide-react";
import { useEffect, useState } from "react";
import { getPublicEnv } from "@/config/env";
import { themeConfig } from "@/config/theme.config";
import { download, fileNameOf, loadLogo, printCardPng, qrMatrix, qrPng, qrSvg, svgDataUrl } from "@/lib/marketing/qr";
import { cn } from "@/lib/utils/cn";
import type { DashboardContent } from "../dashboard.schema";
import { Sheet } from "../ui/Sheet";
import { useToast } from "../ui/Toaster";

type Words = DashboardContent["marketing"];

/** The gold logo in the middle of every QR (the website's own file). */
const LOGO_PATH = "/brand/logo-mark-gold.svg";
const { indigo, gold, ivory } = themeConfig.brand;

/** A CSS font variable's families (the fonts the dashboard has loaded), for drawing on a canvas. */
const fontOf = (variable: string, fallback: string): string => {
  const value = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  return value ? `${value}, ${fallback}` : fallback;
};

/** The branded QR as SVG for a link (made when shown; the library loads only here). */
export const useBrandedQr = (url: string): string | null => {
  const [svg, setSvg] = useState<{ url: string; svg: string } | null>(null);
  useEffect(() => {
    let active = true;
    void Promise.all([qrMatrix(url), loadLogo(LOGO_PATH)]).then(([matrix, logo]) => {
      if (active) setSvg({ url, svg: qrSvg(matrix, { dark: indigo, light: ivory, accent: gold, logo }) });
    });
    return () => {
      active = false;
    };
  }, [url]);
  return svg?.url === url ? svg.svg : null;
};

/** A link's QR picture, at whatever size its box is (the same one that's downloaded). */
export function QrPicture({ svg, label, className }: { svg: string | null; label: string; className?: string }) {
  return (
    <div className={cn("grid aspect-square place-items-center overflow-hidden rounded-3xl bg-brand-ivory p-3 shadow-[0_20px_50px_-30px_rgb(var(--c-primary)/0.7)] ring-1 ring-border", className)}>
      {svg ? (
        // eslint-disable-next-line @next/next/no-img-element -- our own drawing as a data URL; images are unoptimised in the static export
        <img src={svgDataUrl(svg)} alt={label} className="size-full motion-safe:animate-rise" />
      ) : (
        <QrCode className="size-10 animate-pulse text-muted" aria-hidden />
      )}
    </div>
  );
}

/**
 * A link's branded QR (indigo, rounded dots, the gold logo in the middle),
 * to test with a phone, and two downloads: the QR alone, and a print card
 * ("Scan to book a consultation", the website, the logo).
 */
export function QrSheet({ name, url, words, onClose }: { name: string; url: string; words: Words; onClose: () => void }) {
  const svg = useBrandedQr(url);
  const toast = useToast();
  const [making, setMaking] = useState<"qr" | "card" | null>(null);

  const save = async (kind: "qr" | "card") => {
    if (!svg) return;
    setMaking(kind);
    try {
      const blob =
        kind === "qr"
          ? await qrPng(svg)
          : await printCardPng(
              svg,
              { title: words.qr.cardTitle, subtitle: words.qr.cardSubtitle, site: new URL(getPublicEnv().siteUrl).host, name },
              { indigo, gold, ivory, logo: await loadLogo(LOGO_PATH), displayFont: fontOf("--font-jakarta", "sans-serif"), bodyFont: fontOf("--font-poppins", "sans-serif") },
            );
      download(blob, fileNameOf(name, kind));
    } catch {
      toast({ text: words.qr.failed, tone: "error" });
    } finally {
      setMaking(null);
    }
  };

  const button =
    "inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:pointer-events-none disabled:opacity-50";
  return (
    <Sheet title={words.qr.title} closeLabel={words.sheet.close} onClose={onClose}>
      <p className="-mt-3 text-sm text-muted">{words.qr.text}</p>
      <QrPicture svg={svg} label={name} className="mx-auto mt-5 w-full max-w-[18rem]" />
      <p className="mt-3 break-all text-center text-xs text-muted">{url}</p>
      <div className="mt-5 flex flex-col gap-2 sm:flex-row">
        <button type="button" disabled={!svg || making !== null} onClick={() => void save("qr")} className={cn(button, "bg-primary text-on-primary")}>
          <Download className="size-4" aria-hidden />
          {making === "qr" ? words.qr.making : words.qr.qrOnly}
        </button>
        <button type="button" disabled={!svg || making !== null} onClick={() => void save("card")} className={cn(button, "border border-border bg-surface text-fg")}>
          <Printer className="size-4" aria-hidden />
          {making === "card" ? words.qr.making : words.qr.card}
        </button>
      </div>
    </Sheet>
  );
}
