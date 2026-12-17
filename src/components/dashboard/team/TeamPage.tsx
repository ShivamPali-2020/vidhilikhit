"use client";

import { BellRing, CalendarDays, Check, Copy, Crown, Loader2, Mail, MessageCircle, Pencil, RotateCw, Send, Trash2, UserPlus, X, type LucideIcon } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/common/Button";
import { fieldClass, labelClass } from "@/components/common/form/styles";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";
import { i18nConfig } from "@/config/i18n.config";
import { api } from "@/lib/api/client";
import { addMember, loadTeam, removeMember, setOwner, updateMember, type MemberChange } from "@/lib/dashboard/team-data";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { TeamMember, WeeklyLocale } from "@/types";
import { useDashboard } from "../DashboardShell";
import { PageHeader, Panel, Switch } from "../ui/controls";
import { useToast } from "../ui/Toaster";

type Load = { status: "loading" } | { status: "error" } | { status: "ready"; team: TeamMember[] };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** "2 days ago", "yesterday", "just now". */
const ago = (instant: string, now: number) => {
  const seconds = Math.round((Date.parse(instant) - now) / 1000);
  const format = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [
    ["year", 31_536_000],
    ["month", 2_592_000],
    ["week", 604_800],
    ["day", 86_400],
    ["hour", 3_600],
    ["minute", 60],
  ];
  for (const [unit, size] of steps) if (Math.abs(seconds) >= size) return format.format(Math.round(seconds / size), unit);
  return format.format(0, "minute");
};

const nameOf = (member: TeamMember) => member.name || member.email;
const LOCALES: readonly WeeklyLocale[] = ["en", "hi", "mr"];
/** A change to someone's alerts (the same names as on `TeamMember`). */
type AlertChange = Omit<MemberChange, "name">;

/** Team → Send me a test (the signed-in owner's own card): last week's Monday email to them now, in their language. */
function TestButton() {
  const { content, token, email } = useDashboard();
  const a = content.team.alerts;
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const test = async () => {
    setBusy(true);
    try {
      await api.weeklyTest(token);
      toast({ text: fillTemplate(a.testSent, { email }) });
    } catch {
      toast({ text: a.testFailed, tone: "error" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <button
      type="button"
      onClick={() => void test()}
      disabled={busy}
      className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-xs font-semibold text-fg transition-colors hover:border-accent-ink/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60"
    >
      {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Send className="size-3.5 text-accent-ink" aria-hidden />}
      {busy ? a.testing : a.test}
    </button>
  );
}

/** One of a person's alerts: what it is, a line on what it sends, its switch, and (the Monday email) its language. */
function AlertTile({ icon: Icon, title, hint, checked, onChange, label, children }: { icon: LucideIcon; title: string; hint: string; checked: boolean; onChange: (on: boolean) => void; label: string; children?: ReactNode }) {
  return (
    <div className={cn("flex flex-col gap-2 rounded-2xl border p-3 transition-colors", checked ? "border-accent-ink/30 bg-accent/[0.06]" : "border-border/80 bg-bg/40")}>
      <div className="flex items-start gap-2.5">
        <span className={cn("grid size-8 shrink-0 place-items-center rounded-xl transition-colors", checked ? "bg-brand-indigo text-brand-gold" : "bg-subtle text-muted")} aria-hidden>
          <Icon className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-fg">{title}</span>
          <span className="block text-xs leading-snug text-muted">{hint}</span>
        </span>
        <Switch checked={checked} onChange={onChange} label={label} />
      </div>
      {children}
    </div>
  );
}

/** After adding someone: the sign-in link to send them, by copy or WhatsApp. */
function ShareCard({ email, onClose }: { email: string; onClose: () => void }) {
  const { content } = useDashboard();
  const t = content.team.add;
  const [copied, setCopied] = useState(false);
  const link = `${window.location.origin}/${i18nConfig.defaultLocale}/account/`;
  const message = fillTemplate(t.message, { email, link });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <m.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, transition: { duration: 0.15 } }}
      transition={{ duration: 0.3, ease: EASE_OUT_SOFT }}
      className="mt-5 rounded-3xl border border-emerald-600/25 bg-emerald-600/[0.06] p-4 sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold text-fg">{t.share}</p>
          <p className="mt-1 text-sm text-muted [overflow-wrap:anywhere]">{fillTemplate(t.shareText, { email })}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={content.common.dismiss}
          className="grid size-9 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <p className="mt-3 truncate rounded-xl bg-bg px-3 py-2 font-mono text-sm text-fg">{link}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="secondary" className="h-10 px-4" onClick={copy}>
          {copied ? <Check className="size-4 text-emerald-600" aria-hidden /> : <Copy className="size-4" aria-hidden />}
          {copied ? t.copied : t.copy}
        </Button>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(message)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-10 items-center gap-2 rounded-full bg-brand-whatsapp px-4 text-sm font-medium text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <MessageCircle className="size-4" aria-hidden />
          {t.whatsapp}
        </a>
      </div>
    </m.div>
  );
}

/** The owner's form to let someone in. */
function AddMember({ team, onAdded }: { team: TeamMember[]; onAdded: (email: string, name: string) => Promise<boolean> }) {
  const { content } = useDashboard();
  const t = content.team.add;
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [shared, setShared] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!EMAIL.test(clean)) return setError(t.invalid);
    if (team.some((member) => member.email === clean)) return setError(t.exists);
    setError(null);
    setSaving(true);
    const added = await onAdded(clean, name);
    setSaving(false);
    if (added) {
      setShared(clean);
      setEmail("");
      setName("");
    }
  };

  return (
    <Panel title={t.title}>
      <form onSubmit={submit} noValidate className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
        <label className="block">
          <span className={labelClass}>{t.email}</span>
          <input
            type="email"
            inputMode="email"
            autoComplete="off"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder={t.emailPlaceholder}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "team-add-error" : undefined}
            className={fieldClass}
          />
        </label>
        <label className="block">
          <span className={labelClass}>{t.name}</span>
          <input value={name} maxLength={60} onChange={(event) => setName(event.target.value)} placeholder={t.namePlaceholder} className={fieldClass} />
        </label>
        <Button type="submit" className="h-11 sm:col-span-2 xl:col-span-1 xl:w-full" disabled={saving}>
          {saving ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <UserPlus className="size-4" aria-hidden />}
          {t.button}
        </Button>
      </form>
      {error ? (
        <p id="team-add-error" role="alert" className="mt-2 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </p>
      ) : null}
      <AnimatePresence>{shared ? <ShareCard key={shared} email={shared} onClose={() => setShared(null)} /> : null}</AnimatePresence>
    </Panel>
  );
}

/** What an owner can change about someone's role: make an admin an owner, an owner an admin, or step back themselves. */
type OwnerChange = "makeOwner" | "makeAdmin" | "stepBack";

type RowProps = {
  member: TeamMember;
  me: boolean;
  canEdit: boolean;
  canRemove: boolean;
  /** Offered to owners (never for the last owner). */
  ownerChange: OwnerChange | null;
  now: number;
  onChange: (change: AlertChange) => void;
  onRename: (name: string) => Promise<boolean>;
  onRemove: () => void;
  onOwnerChange: () => void;
};

/**
 * One person: who they are, when they last signed in, and (for owners)
 * rename, remove and owner or admin; under it their alerts: booking emails,
 * urgent pushes and (owners) the Monday email in a language.
 */
function MemberRow({ member, me, canEdit, canRemove, ownerChange, now, onChange, onRename, onRemove, onOwnerChange }: RowProps) {
  const { content } = useDashboard();
  const t = content.team;
  const a = t.alerts;
  const languageId = useId();
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(member.name);
  const [confirming, setConfirming] = useState<null | "remove" | "owner">(null);
  const shown = nameOf(member);
  const ownerQuestion = ownerChange ? fillTemplate(t[`${ownerChange}Confirm`], { name: shown }) : "";

  const rename = async (event: FormEvent) => {
    event.preventDefault();
    if (await onRename(name)) setRenaming(false);
  };

  return (
    <m.li
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: 24, transition: { duration: 0.2 } }}
      transition={{ duration: 0.3, ease: EASE_OUT_SOFT }}
      className="py-4 first:pt-0 last:pb-0"
    >
      <div className="flex flex-wrap items-center gap-3 sm:flex-nowrap">
        <span
          className={cn(
            "grid size-11 shrink-0 place-items-center rounded-full font-display text-lg font-bold",
            member.isOwner ? "bg-brand-gold text-brand-indigo ring-4 ring-brand-gold/15" : "bg-brand-indigo text-brand-gold",
          )}
          aria-hidden
        >
          {Array.from(shown)[0]?.toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          {renaming ? (
            <form onSubmit={rename} className="flex items-center gap-2">
              <input
                autoFocus
                value={name}
                maxLength={60}
                onChange={(event) => setName(event.target.value)}
                placeholder={t.namePlaceholder}
                aria-label={t.namePlaceholder}
                className="h-10 min-w-0 flex-1 rounded-xl border border-border bg-bg px-3 text-base text-fg focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40 sm:text-sm"
              />
              <Button type="submit" className="h-10 px-4">
                {t.saveName}
              </Button>
              <button
                type="button"
                onClick={() => {
                  setRenaming(false);
                  setName(member.name);
                }}
                aria-label={content.common.dismiss}
                className="grid size-10 place-items-center rounded-full text-muted hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <X className="size-4" aria-hidden />
              </button>
            </form>
          ) : (
            <p className="flex flex-wrap items-center gap-2">
              <span className="inline-flex min-w-0 items-center gap-1">
                <span className="truncate font-semibold text-fg">{shown}</span>
                {canEdit ? (
                  <button
                    type="button"
                    onClick={() => setRenaming(true)}
                    aria-label={fillTemplate(t.rename, { name: shown })}
                    title={fillTemplate(t.rename, { name: shown })}
                    className="grid size-7 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <Pencil className="size-3.5" aria-hidden />
                  </button>
                ) : null}
              </span>
              {member.isOwner ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-semibold text-accent-ink">
                  <Crown className="size-3" aria-hidden />
                  {t.owner}
                </span>
              ) : (
                <span className="rounded-full bg-subtle px-2 py-0.5 text-[11px] font-semibold text-muted">{t.member}</span>
              )}
              {me ? <span className="rounded-full bg-subtle px-2 py-0.5 text-[11px] font-semibold text-muted">{t.you}</span> : null}
            </p>
          )}
          {member.name && !renaming ? <p className="truncate text-sm text-muted">{member.email}</p> : null}
          <p className="mt-0.5 text-xs text-muted">
            {member.lastSignInAt ? fillTemplate(t.signedIn, { time: ago(member.lastSignInAt, now) }) : t.neverSignedIn}
          </p>
          {ownerChange && !renaming ? (
            <button
              type="button"
              onClick={() => setConfirming("owner")}
              className="mt-1.5 inline-flex items-center gap-1 text-left text-xs font-semibold text-accent-ink underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <Crown className="size-3" aria-hidden />
              {t[ownerChange]}
            </button>
          ) : null}
        </div>
        <div className="flex items-center">
          {canRemove ? (
            <button
              type="button"
              onClick={() => setConfirming("remove")}
              aria-label={fillTemplate(t.remove, { name: shown })}
              title={fillTemplate(t.remove, { name: shown })}
              className="grid size-10 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-rose-600/10 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent dark:hover:text-rose-300"
            >
              <Trash2 className="size-4" aria-hidden />
            </button>
          ) : null}
        </div>
      </div>
      {canEdit ? (
        <section aria-label={`${a.title}: ${shown}`} className="mt-3 grid gap-2 sm:ml-14 sm:grid-cols-2 xl:grid-cols-3">
          <AlertTile icon={Mail} title={t.emails} hint={t.emailsHint} checked={member.notify} onChange={(on) => onChange({ notify: on })} label={`${t.emails}: ${shown}`} />
          <AlertTile icon={BellRing} title={a.urgent} hint={a.urgentHint} checked={member.urgentPush} onChange={(on) => onChange({ urgentPush: on })} label={`${a.urgent}: ${shown}`} />
          {member.isOwner ? (
            <AlertTile icon={CalendarDays} title={a.weekly} hint={a.weeklyHint} checked={member.weeklyEmail} onChange={(on) => onChange({ weeklyEmail: on })} label={`${a.weekly}: ${shown}`}>
              <div className="flex flex-wrap items-center gap-2 pl-[2.625rem]">
                <label htmlFor={languageId} className="text-xs text-muted">
                  {a.language}
                </label>
                <select
                  id={languageId}
                  value={member.weeklyLocale}
                  disabled={!member.weeklyEmail}
                  onChange={(event) => onChange({ weeklyLocale: event.target.value as WeeklyLocale })}
                  className="h-8 min-w-0 rounded-lg border border-border bg-bg px-2 text-sm text-fg focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40 disabled:opacity-50"
                >
                  {LOCALES.map((locale) => (
                    <option key={locale} value={locale}>
                      {a.languages[locale]}
                    </option>
                  ))}
                </select>
                {me ? <TestButton /> : null}
              </div>
            </AlertTile>
          ) : null}
        </section>
      ) : null}
      <AnimatePresence>
        {confirming === "owner" ? (
          <m.div
            key="owner"
            role="alertdialog"
            aria-label={ownerQuestion}
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.15 } }}
            className="mt-3 flex flex-wrap items-center gap-3 rounded-2xl bg-accent/[0.1] p-3 sm:ml-14"
          >
            <p className="min-w-0 flex-1 text-sm text-fg">{ownerQuestion}</p>
            <Button variant="ghost" className="h-10 px-4" onClick={() => setConfirming(null)}>
              {t.keep}
            </Button>
            <Button
              className="h-10 px-4"
              onClick={() => {
                setConfirming(null);
                onOwnerChange();
              }}
            >
              {t.changeYes}
            </Button>
          </m.div>
        ) : null}
        {confirming === "remove" ? (
          <m.div
            key="remove"
            role="alertdialog"
            aria-label={fillTemplate(t.removeConfirm, { name: shown })}
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.15 } }}
            className="mt-3 flex flex-wrap items-center gap-3 rounded-2xl bg-rose-600/[0.07] p-3 sm:ml-14"
          >
            <p className="min-w-0 flex-1 text-sm text-fg">{fillTemplate(t.removeConfirm, { name: shown })}</p>
            <Button variant="ghost" className="h-10 px-4" onClick={() => setConfirming(null)}>
              {t.keep}
            </Button>
            <button
              type="button"
              onClick={onRemove}
              className="inline-flex h-10 items-center rounded-full bg-rose-700 px-4 text-sm font-medium text-white transition-colors hover:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {t.removeYes}
            </button>
          </m.div>
        ) : null}
      </AnimatePresence>
    </m.li>
  );
}

/**
 * Team (`/dashboard/team/`): who can open the dashboard, and each person's
 * alerts (booking emails, urgent pushes, and for owners the Monday Insights
 * email in their language). An owner adds people (then sends them the sign-in link), renames
 * and removes them, and makes others owners or admins (stepping back
 * themselves too, while another owner remains); an admin can change only
 * their own name and emails. The database enforces the same, so this only
 * hides what isn't allowed.
 */
export function TeamPage() {
  const { content, email: myEmail, role } = useDashboard();
  const t = content.team;
  const toast = useToast();
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [now] = useState(() => Date.now());
  const isOwner = role === "owner";

  useEffect(() => {
    let active = true;
    loadTeam().then(
      (team) => active && setLoad({ status: "ready", team }),
      () => active && setLoad({ status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  const owners = load.status === "ready" ? load.team.filter((member) => member.isOwner).length : 0;
  const setTeam = (update: (team: TeamMember[]) => TeamMember[]) =>
    setLoad((current) => (current.status === "ready" ? { status: "ready", team: update(current.team) } : current));
  const reload = () => setAttempt((count) => count + 1);
  const failed = () => toast({ text: content.common.error, tone: "error" });

  const add = async (email: string, name: string) => {
    try {
      await addMember(email, name);
      toast({ text: fillTemplate(t.add.added, { name: name.trim() || email }) });
      reload();
      return true;
    } catch {
      failed();
      return false;
    }
  };

  /** Booking emails, urgent alerts, the Monday email and its language: shown at once, put back if it doesn't save. */
  const change = async (member: TeamMember, patch: AlertChange) => {
    const a = t.alerts;
    const name = nameOf(member);
    const next = { ...member, ...patch };
    setTeam((team) => team.map((item) => (item.email === member.email ? next : item)));
    try {
      if (!(await updateMember(member.email, patch))) throw new Error("not allowed");
      const text =
        patch.notify !== undefined
          ? fillTemplate(patch.notify ? t.emailsOn : t.emailsOff, { name })
          : patch.urgentPush !== undefined
            ? fillTemplate(patch.urgentPush ? a.urgentOn : a.urgentOff, { name })
            : patch.weeklyEmail !== undefined
              ? fillTemplate(patch.weeklyEmail ? a.weeklyOn : a.weeklyOff, { name })
              : fillTemplate(a.languageSet, { name, language: a.languages[next.weeklyLocale] });
      toast({ text });
    } catch {
      setTeam((team) => team.map((item) => (item.email === member.email ? member : item)));
      failed();
    }
  };

  const rename = async (member: TeamMember, name: string) => {
    try {
      if (!(await updateMember(member.email, { name }))) throw new Error("not allowed");
      setTeam((team) => team.map((item) => (item.email === member.email ? { ...item, name: name.trim() } : item)));
      toast({ text: t.renamed });
      return true;
    } catch {
      failed();
      return false;
    }
  };

  const changeOwner = async (member: TeamMember) => {
    const owner = !member.isOwner;
    try {
      await setOwner(member.email, owner);
      toast({ text: fillTemplate(owner ? t.nowOwner : t.nowAdmin, { name: nameOf(member) }) });
      // Stepping back changes what this page (and the dashboard) offers: start afresh.
      if (member.email === myEmail) window.location.reload();
      else reload();
    } catch (error) {
      const message = error instanceof Error ? error.message : (error as { message?: string } | null)?.message ?? "";
      toast({ text: message.includes("at least one owner") ? t.lastOwner : content.common.error, tone: "error" });
      reload();
    }
  };

  const remove = async (member: TeamMember) => {
    setTeam((team) => team.filter((item) => item.email !== member.email));
    try {
      if (!(await removeMember(member.email))) throw new Error("not allowed");
      toast({ text: fillTemplate(t.removed, { name: nameOf(member) }) });
    } catch {
      failed();
      reload();
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t.title} text={t.text} />

      {load.status === "loading" ? (
        <p role="status" className="py-16 text-center text-muted">
          {t.loading}
        </p>
      ) : null}
      {load.status === "error" ? (
        <div role="alert" className="rounded-3xl border border-border bg-surface p-6 text-center">
          <p className="text-fg">{content.gate.error}</p>
          <Button variant="secondary" className="mt-4" onClick={reload}>
            <RotateCw className="size-4" aria-hidden />
            {content.gate.retry}
          </Button>
        </div>
      ) : null}

      {load.status === "ready" ? (
        <div className={cn("grid grid-cols-1 items-start gap-6", isOwner ? "xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]" : "max-w-4xl")}>
          {isOwner ? (
            <div className="space-y-4 xl:sticky xl:top-8 xl:order-2">
              <AddMember team={load.team} onAdded={add} />
              <div className="space-y-2 rounded-3xl border border-border/85 bg-surface p-5 text-xs leading-relaxed text-muted">
                <p>{t.roles}</p>
                <p>{t.ownersNote}</p>
              </div>
            </div>
          ) : null}
          <Panel title={t.title} className={isOwner ? "xl:order-1" : undefined}>
            <ul className="divide-y divide-border">
              <AnimatePresence initial={false}>
                {load.team.map((member) => (
                  <MemberRow
                    key={member.email}
                    member={member}
                    me={member.email === myEmail}
                    canEdit={isOwner || member.email === myEmail}
                    canRemove={isOwner && !member.isOwner}
                    ownerChange={!isOwner ? null : !member.isOwner ? "makeOwner" : owners < 2 ? null : member.email === myEmail ? "stepBack" : "makeAdmin"}
                    now={now}
                    onChange={(patch) => change(member, patch)}
                    onRename={(name) => rename(member, name)}
                    onRemove={() => remove(member)}
                    onOwnerChange={() => changeOwner(member)}
                  />
                ))}
              </AnimatePresence>
            </ul>
            {!isOwner ? (
              <div className="mt-5 space-y-2 border-t border-border pt-4 text-xs text-muted">
                <p>{t.roles}</p>
                <p>{t.ownerOnly}</p>
              </div>
            ) : null}
          </Panel>
        </div>
      ) : null}
    </div>
  );
}
