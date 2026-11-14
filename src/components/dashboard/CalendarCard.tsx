"use client";

import { CalendarCheck2, CalendarX2, Check, CircleAlert, Loader2, Plus, X } from "lucide-react";
import { useEffect, useEffectEvent, useId, useState } from "react";
import { Button } from "@/components/common/Button";
import { ApiError, api } from "@/lib/api/client";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import { looksLikeEmail } from "@/lib/account/auth";
import { formatDateTime } from "@/lib/format";
import type { CalendarSettings, GoogleStatusResponse } from "@/types";
import type { DashboardContent } from "./dashboard.schema";
import { useDashboard } from "./DashboardShell";
import { IST } from "./parts";
import { useToast } from "./ui/Toaster";

type Calendar = { status: "loading" } | { status: "off" } | { status: "error" } | ({ status: "ready" } & GoogleStatusResponse);

type GoogleResult = keyof DashboardContent["calendar"]["results"];

const RESULTS: readonly GoogleResult[] = ["connected", "denied", "missing_scope", "failed"];

/**
 * The Google Calendar connection: its busy times are left out of the open
 * times, and confirmed sessions are added to it with a Meet link. Connecting
 * goes through Google's consent page and comes back here with `?google=…`.
 * Only owners connect or change it; team members see how it stands.
 */
export function CalendarCard() {
  const { token, content, isOwner } = useDashboard();
  const c = content.calendar;
  const [calendar, setCalendar] = useState<Calendar>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [connecting, setConnecting] = useState(false);
  const [result, setResult] = useState<GoogleResult | null>(null);

  useEffect(() => {
    let active = true;
    api.googleStatus(token).then(
      (status) => active && setCalendar({ status: "ready", ...status }),
      (error: unknown) => active && setCalendar({ status: error instanceof ApiError && error.status === 503 ? "off" : "error" }),
    );
    return () => {
      active = false;
    };
  }, [token, attempt]);

  // Back from Google: say how it went and tidy `?google=` out of the address.
  const readResult = useEffectEvent(() => {
    const url = new URL(window.location.href);
    const value = url.searchParams.get("google");
    if (!value) return;
    setResult(RESULTS.find((item) => item === value) ?? "failed");
    url.searchParams.delete("google");
    window.history.replaceState(null, "", url.toString());
  });
  useEffect(() => {
    const frame = requestAnimationFrame(() => readResult());
    return () => cancelAnimationFrame(frame);
  }, []);

  const connect = async () => {
    setConnecting(true);
    try {
      const { url } = await api.googleConnect(window.location.href, token);
      window.location.assign(url);
    } catch {
      setConnecting(false);
      setResult("failed");
    }
  };

  const disconnect = async () => {
    setConnecting(true);
    try {
      await api.googleDisconnect(token);
    } finally {
      setConnecting(false);
      setCalendar({ status: "loading" });
      setAttempt((count) => count + 1);
    }
  };

  const connected = calendar.status === "ready" && calendar.connected;

  return (
    <section aria-labelledby="calendar-title" className={cn("rounded-3xl border p-5", connected ? "border-border bg-surface" : "border-accent-ink/30 bg-accent/[0.06]")}>
      <div className="flex items-start gap-3">
        {connected ? (
          <CalendarCheck2 className="mt-0.5 size-5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
        ) : (
          <CalendarX2 className="mt-0.5 size-5 shrink-0 text-accent-ink" aria-hidden />
        )}
        <div className="min-w-0">
          <h2 id="calendar-title" className="font-semibold text-fg">
            {c.title}
          </h2>
          <p className="mt-0.5 text-sm text-muted [overflow-wrap:anywhere]">
            {calendar.status === "loading"
              ? c.loading
              : calendar.status === "off"
                ? c.notSetUp
                : calendar.status === "error"
                  ? c.error
                  : calendar.connected
                    ? fillTemplate(c.connected, { email: calendar.email ?? "" })
                    : c.notConnected}
          </p>
          {result ? (
            <p role="status" className={cn("mt-1 text-sm font-medium", result === "connected" ? "text-emerald-700 dark:text-emerald-300" : "text-rose-700 dark:text-rose-300")}>
              {c.results[result]}
            </p>
          ) : null}
        </div>
      </div>
      {calendar.status === "ready" && !isOwner ? <p className="mt-3 text-xs text-muted">{c.ownerOnly}</p> : null}
      {connected && isOwner ? <CalendarSettingsPanel account={calendar.email ?? ""} /> : null}
      {calendar.status === "ready" && isOwner ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant={connected ? "secondary" : "primary"} disabled={connecting} onClick={connect}>
            {connecting ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            {connecting ? c.opening : connected ? c.reconnect : c.connect}
          </Button>
          {connected ? (
            <Button variant="ghost" disabled={connecting} onClick={disconnect}>
              {c.disconnect}
            </Button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

type Labels = DashboardContent["calendar"];

/**
 * Owners, once connected: who else is invited to every confirmed session
 * ("Also invite"), and other calendars read for busy times (shared with the
 * booking account as free/busy only), each saying whether it can be seen.
 * Saved at once.
 */
function CalendarSettingsPanel({ account }: { account: string }) {
  const { token, content } = useDashboard();
  const toast = useToast();
  const c = content.calendar;
  const [settings, setSettings] = useState<CalendarSettings | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    api.calendarSettings(token).then(
      (loaded) => active && setSettings(loaded),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [token]);

  const save = async (next: { alsoInvite: string[]; calendars: string[] }) => {
    setSaving(true);
    try {
      setSettings(await api.saveCalendarSettings(next, token));
      toast({ text: c.saved });
    } catch {
      toast({ text: c.invalid, tone: "error" });
    } finally {
      setSaving(false);
    }
  };

  if (!settings) return null;
  const invite = settings.alsoInvite;
  const calendars = settings.calendars.map((calendar) => calendar.id);

  return (
    <div className="mt-5 space-y-5 border-t border-border pt-5">
      <p className="rounded-2xl bg-emerald-600/[0.07] px-4 py-3 text-sm text-emerald-900 dark:text-emerald-100">{c.availableTip}</p>
      <EmailList
        labels={c.invite}
        title={c.invite.title}
        text={c.invite.text}
        items={invite.map((email) => ({ email, note: null }))}
        saving={saving}
        onAdd={(email) => save({ alsoInvite: [...invite, email], calendars })}
        onRemove={(email) => save({ alsoInvite: invite.filter((item) => item !== email), calendars })}
        invalid={c.invalid}
      />
      <EmailList
        labels={c.others}
        title={c.others.title}
        text={fillTemplate(c.others.text, { account })}
        items={settings.calendars.map((calendar) => ({ email: calendar.id, note: calendar.access }))}
        accessLabels={c.others.access}
        saving={saving}
        onAdd={(email) => save({ alsoInvite: invite, calendars: [...calendars, email] })}
        onRemove={(email) => save({ alsoInvite: invite, calendars: calendars.filter((item) => item !== email) })}
        invalid={c.invalid}
        footer={fillTemplate(c.others.how, { account })}
      />
      {settings.syncError ? (
        <p className="text-xs text-rose-700 dark:text-rose-300">{fillTemplate(c.syncError, { error: settings.syncError })}</p>
      ) : settings.syncedAt ? (
        <p className="text-xs text-muted">{fillTemplate(c.synced, { time: formatDateTime(settings.syncedAt, "en", IST) })}</p>
      ) : null}
    </div>
  );
}

function EmailList({
  labels,
  title,
  text,
  items,
  accessLabels,
  saving,
  onAdd,
  onRemove,
  invalid,
  footer,
}: {
  labels: Pick<Labels["invite"], "placeholder" | "add" | "remove" | "empty">;
  title: string;
  text: string;
  items: { email: string; note: CalendarSettings["calendars"][number]["access"] | null }[];
  accessLabels?: Labels["others"]["access"];
  saving: boolean;
  onAdd: (email: string) => void;
  onRemove: (email: string) => void;
  invalid: string;
  footer?: string;
}) {
  const id = useId();
  const [draft, setDraft] = useState("");
  const [wrong, setWrong] = useState(false);
  const add = () => {
    const email = draft.trim().toLowerCase();
    if (!looksLikeEmail(email)) {
      setWrong(true);
      return;
    }
    setWrong(false);
    setDraft("");
    if (!items.some((item) => item.email === email)) onAdd(email);
  };
  return (
    <div>
      <h3 className="text-sm font-semibold text-fg">{title}</h3>
      <p className="mt-0.5 text-xs text-muted [overflow-wrap:anywhere]">{text}</p>
      <ul className="mt-2.5 space-y-1.5">
        {items.length === 0 ? <li className="text-xs text-muted">{labels.empty}</li> : null}
        {items.map((item) => (
          <li key={item.email} className="flex items-center gap-2 rounded-2xl border border-border bg-bg py-1.5 pl-3.5 pr-1.5 text-sm">
            <span className="min-w-0 flex-1 truncate text-fg">{item.email}</span>
            {item.note && accessLabels ? (
              <span
                className={cn(
                  "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                  item.note === "ok" ? "bg-emerald-600/10 text-emerald-800 dark:text-emerald-200" : item.note === "no_access" ? "bg-amber-500/15 text-amber-800 dark:text-amber-200" : "bg-subtle text-muted",
                )}
              >
                {item.note === "ok" ? <Check className="size-3" aria-hidden /> : item.note === "no_access" ? <CircleAlert className="size-3" aria-hidden /> : null}
                {accessLabels[item.note]}
              </span>
            ) : null}
            <button
              type="button"
              disabled={saving}
              onClick={() => onRemove(item.email)}
              aria-label={fillTemplate(labels.remove, { email: item.email })}
              className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <X className="size-4" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <form
        className="mt-2.5 flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          add();
        }}
      >
        <label htmlFor={id} className="sr-only">
          {title}
        </label>
        <input
          id={id}
          type="email"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={labels.placeholder}
          aria-invalid={wrong || undefined}
          className="h-10 w-full min-w-0 rounded-full border border-border bg-bg px-4 text-base text-fg focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40 aria-[invalid=true]:border-rose-500 sm:text-sm"
        />
        <Button type="submit" variant="secondary" className="h-9 self-start px-4" disabled={saving || !draft.trim()}>
          <Plus className="size-4" aria-hidden />
          {labels.add}
        </Button>
      </form>
      {wrong ? <p className="mt-1.5 text-xs text-rose-700 dark:text-rose-300">{invalid}</p> : null}
      {footer ? <p className="mt-2 text-xs text-muted">{footer}</p> : null}
    </div>
  );
}
