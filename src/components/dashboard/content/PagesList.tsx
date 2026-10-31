"use client";

import { ChevronRight, FileText, RotateCw } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/common/Button";
import { i18nConfig } from "@/config/i18n.config";
import { layoutKey, pageKey } from "@/lib/content/page-seeds";
import { loadPending } from "@/lib/dashboard/content-data";
import { editablePages, type EditablePage } from "@/lib/dashboard/pages";
import type { DashboardContent } from "../dashboard.schema";
import { useDashboard } from "../DashboardShell";
import { Panel } from "../ui/controls";

type Load = { status: "loading" } | { status: "error" } | { status: "ready"; pending: Set<string> };

/** Whether any of a page's documents (its words in a language, or its layout) has saved changes not live yet. */
const hasPending = (page: EditablePage, pending: Set<string>) =>
  pending.has(layoutKey(page.key)) || i18nConfig.locales.some((locale) => pending.has(pageKey(page.key, locale)));

/**
 * Pages (`/dashboard/pages/`): every website page whose words can be edited,
 * in three groups (pages, free tools, policies), each showing whether it has
 * saved changes that aren't live yet.
 */
export function PagesList() {
  const { content } = useDashboard();
  const p = content.pages;
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    loadPending().then(
      (documents) => active && setLoad({ status: "ready", pending: new Set(documents.map((document) => document.key)) }),
      () => active && setLoad({ status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  const pages = editablePages();
  const groups = (Object.keys(p.groups) as (keyof DashboardContent["pages"]["groups"])[]).map((group) => ({
    group,
    pages: pages.filter((page) => page.group === group),
  }));

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-3xl font-semibold text-fg">{p.title}</h1>
        <p className="mt-1 max-w-2xl text-muted">{p.text}</p>
      </header>
      {load.status === "error" ? (
        <div role="alert" className="rounded-3xl border border-border bg-surface p-6 text-center">
          <p className="text-fg">{content.gate.error}</p>
          <Button variant="secondary" className="mt-4" onClick={() => setAttempt((count) => count + 1)}>
            <RotateCw className="size-4" aria-hidden />
            {content.gate.retry}
          </Button>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {groups.map(({ group, pages: list }) => (
            <Panel key={group} title={p.groups[group]} className={group === "main" ? "lg:row-span-2" : undefined}>
              <ul className="-my-1 divide-y divide-border">
                {list.map((page) => (
                  <li key={page.key}>
                    <Link
                      href={`/dashboard/page/?page=${page.key}`}
                      className="group flex items-center gap-3 rounded-2xl px-2 py-3 transition-colors hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-indigo text-brand-gold">
                        <FileText className="size-4" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium text-fg">{p.names[page.key as keyof typeof p.names] ?? page.key}</span>
                        <span className="block truncate font-mono text-xs text-muted">{page.path}</span>
                      </span>
                      {load.status === "ready" && hasPending(page, load.pending) ? (
                        <span className="shrink-0 rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-semibold text-accent-ink">{p.unpublished}</span>
                      ) : null}
                      <ChevronRight className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}
