"use client";

import { BadgePercent, LoaderCircle, Mail } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/common/Button";
import { handOverClients } from "@/lib/dashboard/client-handover";
import { createCampaign } from "@/lib/dashboard/marketing-data";
import { fillTemplate } from "@/lib/format";
import type { ClientRowItem } from "@/types";
import { useDashboard } from "../../DashboardShell";

type Props = {
  /** The list's name, shown on New offer ("Made for the 34 clients in Drifting clients"). */
  title: string;
  total: number;
  /** How many of them get marketing emails (the whole list, from the database). */
  subscribed: number;
  /** The most rows one read gives (the database's own limit). */
  cap: number;
  /** Reads the whole list (up to `cap`). */
  load: () => Promise<ClientRowItem[]>;
};

/**
 * Owners: do something with everyone in a Clients list. **Make an offer for
 * them** opens New offer for these clients, handed over in sessionStorage
 * (a list can be too long for a link). **Email them** makes a campaign draft
 * for the ones who get marketing emails and opens it, saying how many it
 * leaves out.
 */
export function ClientActions({ title, total, subscribed, cap, load }: Props) {
  const { content } = useDashboard();
  const a = content.insights.clients.list.actions;
  const router = useRouter();
  const [busy, setBusy] = useState<null | "offer" | "email">(null);
  const [failed, setFailed] = useState(false);

  const run = async (kind: "offer" | "email") => {
    setBusy(kind);
    setFailed(false);
    try {
      const rows = await load();
      if (kind === "offer") {
        handOverClients(window.sessionStorage, rows.map((row) => row.email), title, Date.now());
        router.push("/dashboard/offer/?new=1&clients=1");
      } else {
        const chosen = rows.filter((row) => row.subscribed).map((row) => row.email);
        router.push(`/dashboard/campaign/?id=${await createCampaign({ audience: "chosen", chosen })}`);
      }
    } catch {
      setFailed(true);
      setBusy(null);
    }
  };

  const left = total - subscribed;
  const spin = <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden />;
  return (
    <section aria-label={a.title} className="rounded-2xl border border-accent-ink/25 bg-accent/5 p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-accent-ink">{a.title}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="secondary" className="h-9 px-4" disabled={busy !== null} onClick={() => void run("offer")}>
          {busy === "offer" ? spin : <BadgePercent className="size-4" aria-hidden />}
          {a.offer}
        </Button>
        <Button variant="secondary" className="h-9 px-4" disabled={busy !== null || subscribed === 0} onClick={() => void run("email")}>
          {busy === "email" ? spin : <Mail className="size-4" aria-hidden />}
          {subscribed === 0 ? a.emailNone : fillTemplate(a.email, { count: subscribed.toLocaleString("en-IN") })}
        </Button>
      </div>
      {left > 0 && subscribed > 0 ? <p className="mt-2 text-xs text-muted">{fillTemplate(a.left, { count: left.toLocaleString("en-IN") })}</p> : null}
      {total > cap ? <p className="mt-1 text-xs text-muted">{fillTemplate(a.capped, { count: cap.toLocaleString("en-IN") })}</p> : null}
      {failed ? (
        <p role="alert" className="mt-2 text-sm text-rose-700 dark:text-rose-300">
          {a.failed}
        </p>
      ) : null}
    </section>
  );
}
