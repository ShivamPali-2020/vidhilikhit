"use client";

import { createContext, use, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ApiError, api } from "@/lib/api/client";
import { discardDraft, loadLastPublish, loadPending } from "@/lib/dashboard/content-data";
import { countReviewChangesSince } from "@/lib/dashboard/reviews-data";
import type { ContentDocument, ContentPublish } from "@/types";

/** Where the last publish is: going live, the site rebuilding, live, or a problem. */
export type PublishTracker =
  | { status: "idle" }
  | { status: "publishing" }
  | { status: "building"; publishedAt: string; startedAt: number; keys: string[] }
  | { status: "live"; publishedAt: string }
  | { status: "slow"; publishedAt: string; startedAt: number }
  | { status: "no_hook" | "failed" | "error" };

type PublishContextValue = {
  /** Saved changes that aren't live yet. */
  pending: ContentDocument[];
  /** Reviews approved, hidden or edited since the last publish (they show on the site after the next). */
  reviewChanges: number;
  /** Everything waiting to go live: the documents, plus one for reviews when they changed. */
  waiting: number;
  last: ContentPublish | null;
  tracker: PublishTracker;
  /** Reads the pending changes again (after saving a draft). */
  refresh: () => void;
  publish: () => Promise<void>;
  discard: (document: ContentDocument) => Promise<void>;
  /** Back to idle after a finished publish has been seen. */
  dismiss: () => void;
  /** The Publish sheet (one for the whole dashboard). */
  sheetOpen: boolean;
  setSheetOpen: (open: boolean) => void;
};

const PublishContext = createContext<PublishContextValue | null>(null);

/** The content store's publishing state (inside `PublishProvider`). */
export const usePublish = (): PublishContextValue => {
  const value = use(PublishContext);
  if (!value) throw new Error("usePublish needs PublishProvider");
  return value;
};

/** Remembered across reloads, so a rebuild in progress is still followed. */
const STORAGE_KEY = "vl-publish";
const POLL_MS = 8_000;
/** A rebuild usually takes about two minutes; after this long it's "taking longer than usual". */
const SLOW_MS = 10 * 60_000;

const remembered = (): PublishTracker => {
  try {
    const value = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null") as PublishTracker | null;
    return value && value.status === "building" ? value : { status: "idle" };
  } catch {
    return { status: "idle" };
  }
};

const remember = (tracker: PublishTracker) => {
  try {
    if (tracker.status === "building") window.localStorage.setItem(STORAGE_KEY, JSON.stringify(tracker));
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Private windows may refuse storage; the tracker still works until a reload.
  }
};

/** The site's `build-info.json`: when the live build ran and the content it holds. */
const liveBuild = async (): Promise<{ builtAt: string | null; contentVersion: string | null } | null> => {
  try {
    const response = await fetch(`/build-info.json?t=${Date.now()}`, { cache: "no-store" });
    return response.ok ? ((await response.json()) as { builtAt: string | null; contentVersion: string | null }) : null;
  } catch {
    return null;
  }
};

/**
 * Publishing for the whole dashboard: the saved-but-not-live changes, the
 * Publish action (through the backend, which also starts Cloudflare's
 * rebuild), and a tracker that watches the site's `build-info.json` until the
 * new content is live.
 */
export function PublishProvider({ token, children }: { token: string; children: ReactNode }) {
  const [pending, setPending] = useState<ContentDocument[]>([]);
  const [reviewChanges, setReviewChanges] = useState(0);
  const [last, setLast] = useState<ContentPublish | null>(null);
  const [tracker, setTrackerState] = useState<PublishTracker>({ status: "idle" });
  const [sheetOpen, setSheetOpen] = useState(false);
  const trackerRef = useRef(tracker);

  const setTracker = useCallback((next: PublishTracker) => {
    trackerRef.current = next;
    remember(next);
    setTrackerState(next);
  }, []);

  const refresh = useCallback(() => {
    Promise.all([loadPending(), loadLastPublish()]).then(
      async ([documents, publish]) => {
        setPending(documents);
        setLast(publish);
        setReviewChanges(await countReviewChangesSince(publish?.publishedAt ?? null).catch(() => 0));
      },
      () => undefined,
    );
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      refresh();
      const saved = remembered();
      if (saved.status === "building") setTracker(saved);
    });
    return () => cancelAnimationFrame(frame);
  }, [refresh, setTracker]);

  // While building, ask the site which content it has until it's the new one.
  useEffect(() => {
    if (tracker.status !== "building") return;
    const check = async () => {
      const current = trackerRef.current;
      if (current.status !== "building") return;
      const build = await liveBuild();
      const ready =
        build &&
        (current.keys.length > 0
          ? build.contentVersion !== null && Date.parse(build.contentVersion) >= Date.parse(current.publishedAt)
          : build.builtAt !== null && Date.parse(build.builtAt) >= current.startedAt);
      if (ready) setTracker({ status: "live", publishedAt: current.publishedAt });
      else if (Date.now() - current.startedAt > SLOW_MS) setTracker({ status: "slow", publishedAt: current.publishedAt, startedAt: current.startedAt });
    };
    const timer = window.setInterval(check, POLL_MS);
    return () => window.clearInterval(timer);
  }, [tracker.status, setTracker]);

  const publish = useCallback(async () => {
    setTracker({ status: "publishing" });
    try {
      const result = await api.publish(token);
      refresh();
      if (result.build === "started") setTracker({ status: "building", publishedAt: result.publishedAt, startedAt: Date.now(), keys: result.keys });
      else setTracker({ status: result.build === "not_configured" ? "no_hook" : "failed" });
    } catch (error) {
      console.error(error instanceof ApiError ? error.message : error);
      setTracker({ status: "error" });
    }
  }, [token, refresh, setTracker]);

  const discard = useCallback(
    async (document: ContentDocument) => {
      await discardDraft(document);
      refresh();
    },
    [refresh],
  );

  const dismiss = useCallback(() => setTracker({ status: "idle" }), [setTracker]);

  return (
    <PublishContext
      value={{ pending, reviewChanges, waiting: pending.length + (reviewChanges > 0 ? 1 : 0), last, tracker, refresh, publish, discard, dismiss, sheetOpen, setSheetOpen }}
    >
      {children}
    </PublishContext>
  );
}
