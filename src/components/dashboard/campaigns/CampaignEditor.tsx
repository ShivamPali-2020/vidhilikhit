"use client";

import { ArrowLeft, Loader2, RotateCw, Send, TestTube2, Trash2, X } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useId, useState } from "react";
import { Button } from "@/components/common/Button";
import { fieldClass, hintClass, labelClass } from "@/components/common/form/styles";
import { NoteView } from "@/components/common/NoteView";
import { ApiError, api } from "@/lib/api/client";
import { istDate, istInstant, istTime } from "@/lib/dashboard/hours";
import { loyalEmails } from "@/lib/clients/loyalty";
import { loadClientTypes } from "@/lib/dashboard/client-types-data";
import { loadBookings } from "@/lib/dashboard/dashboard-data";
import { deleteCampaign, loadCampaign, loadSubscribers, saveCampaign, type CampaignFields } from "@/lib/dashboard/marketing-data";
import { fillTemplate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { Campaign, CampaignKind, ClientTypes, Subscriber, WritingLanguage } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import { useDashboard } from "../DashboardShell";
import { NoteField } from "../notes/NoteField";
import { IST } from "../parts";
import { ChoiceChips, Panel, Segmented } from "../ui/controls";
import { SaveBar } from "../ui/SaveBar";
import { useToast } from "../ui/Toaster";
import { CampaignStatus } from "./CampaignsPage";

type Load =
  | { status: "loading" }
  | { status: "missing" }
  | { status: "error" }
  | { status: "ready"; campaign: Campaign; subscribed: Set<string>; loyal: Set<string>; types: ClientTypes };
type Labels = DashboardContent["campaigns"]["editor"];

const KINDS: readonly CampaignKind[] = ["offer", "greeting", "newsletter", "blog", "update"];
const MAX_SUBJECT = 150;
const MAX_BODY = 20_000;
/** While a campaign goes out, its counts refresh this often. */
const REFRESH_MS = 15_000;

const fieldsOf = (campaign: Campaign): CampaignFields => ({
  kind: campaign.kind,
  subject: campaign.subject,
  body: campaign.body,
  audience: campaign.audience,
  chosen: campaign.chosen,
  tagId: campaign.tagId,
});
const sameFields = (a: CampaignFields, b: CampaignFields) => JSON.stringify(a) === JSON.stringify(b);

/** The backend's refusal in the owner's words. */
const problemText = (error: unknown, labels: Labels) =>
  error instanceof ApiError ? (labels.problems[error.code as keyof Labels["problems"]] ?? labels.problems.other) : labels.problems.other;

/** An inline "are you sure?" with two buttons. */
function Ask({ text, yes, no, onYes, onNo, danger }: { text: string; yes: string; no: string; onYes: () => void; onNo: () => void; danger?: boolean }) {
  return (
    <m.div
      role="alertdialog"
      aria-label={text}
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className={cn("flex flex-wrap items-center gap-2 rounded-2xl p-3 pl-4", danger ? "bg-rose-600/[0.07]" : "bg-accent/10")}
    >
      <p className="min-w-0 flex-1 basis-56 text-sm text-fg">{text}</p>
      <Button variant="ghost" className="h-9 px-3" onClick={onNo}>
        {no}
      </Button>
      {danger ? (
        <button type="button" onClick={onYes} className="inline-flex h-9 items-center rounded-full bg-rose-700 px-4 text-sm font-medium text-white hover:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
          {yes}
        </button>
      ) : (
        <Button className="h-9 px-4" onClick={onYes}>
          {yes}
        </Button>
      )}
    </m.div>
  );
}

/**
 * One campaign (`/dashboard/campaign/?id=…`, owners). A draft: what it is,
 * the subject and the email (the notes editor; `{name}` becomes each
 * client's first name), who gets it (everyone subscribed, the Loyal clients,
 * a tag's clients, or the clients
 * chosen on the Clients page), now or at a time, a test to the owner, and a
 * preview. Saved with the save bar; sending saves first. Once scheduled or
 * sent it's read-only, with its counts, **Unschedule to edit** or **Stop
 * sending**.
 */
export function CampaignEditor() {
  const { content, token, email: ownerEmail } = useDashboard();
  const c = content.campaigns;
  const e = c.editor;
  const router = useRouter();
  const toast = useToast();
  const ids = { subject: useId(), date: useId(), time: useId() };
  const [id, setId] = useState<string | null | undefined>(undefined);
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState<CampaignFields | null>(null);
  const [language, setLanguage] = useState<WritingLanguage>("en");
  const [when, setWhen] = useState<"now" | "later">("now");
  const [at, setAt] = useState({ date: "", time: "10:00" });
  /** Today in India, the first day a campaign can be scheduled for (set once it loads). */
  const [today, setToday] = useState("");
  const [busy, setBusy] = useState<null | "save" | "send" | "test" | "cancel" | "delete">(null);
  const [asking, setAsking] = useState<null | "send" | "stop" | "delete">(null);
  const [problem, setProblem] = useState<string | null>(null);

  const readAddress = useEffectEvent(() => {
    const value = new URLSearchParams(window.location.search).get("id");
    setId(value);
    if (!value) setLoad({ status: "missing" });
  });
  useEffect(() => {
    const frame = requestAnimationFrame(() => readAddress());
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!id) return;
    let active = true;
    Promise.all([loadCampaign(id), loadSubscribers(), loadClientTypes(), loadBookings({ limit: 3000 })]).then(
      ([campaign, subscribers, types, bookings]) => {
        if (!active) return;
        if (!campaign) return setLoad({ status: "missing" });
        // Who is Loyal now; the backend works it out again when the campaign sends.
        const loyal = loyalEmails(
          bookings.map((booking) => ({ email: booking.contactEmail, status: booking.status, endsAt: booking.endsAt })),
          types.loyalty,
          Date.now(),
        );
        setLoad({ status: "ready", campaign, subscribed: new Set(subscribers.filter((row: Subscriber) => row.subscribed).map((row) => row.email)), loyal, types });
        setDraft(fieldsOf(campaign));
        setToday(istDate(Date.now()));
        setAt((current) => (current.date ? current : { date: istDate(Date.now() + 86_400_000), time: current.time }));
      },
      () => active && setLoad({ status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [id, attempt]);

  // The counts move while it goes out.
  const sending = load.status === "ready" && load.campaign.status === "sending";
  useEffect(() => {
    if (!sending) return;
    const timer = window.setInterval(() => setAttempt((count) => count + 1), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [sending]);

  const back = (
    <Link href="/dashboard/campaigns/" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition-colors hover:text-fg">
      <ArrowLeft className="size-4" aria-hidden />
      {e.back}
    </Link>
  );

  if (load.status !== "ready" || !draft) {
    return (
      <div className="space-y-4">
        {back}
        {load.status === "missing" || load.status === "error" ? (
          <div role="alert" className="rounded-3xl border border-border bg-surface p-6 text-center">
            <p className="text-fg">{load.status === "missing" ? e.notFound : content.gate.error}</p>
            {load.status === "error" ? (
              <Button variant="secondary" className="mt-4" onClick={() => setAttempt((count) => count + 1)}>
                <RotateCw className="size-4" aria-hidden />
                {content.gate.retry}
              </Button>
            ) : null}
          </div>
        ) : (
          <p role="status" className="py-16 text-center text-muted">
            {e.loading}
          </p>
        )}
      </div>
    );
  }

  const { campaign, subscribed, loyal, types } = load;
  const editable = campaign.status === "draft";
  const saved = fieldsOf(campaign);
  const dirty = editable && !sameFields(saved, draft);
  const chosenSubscribed = draft.chosen.filter((address) => subscribed.has(address.toLowerCase())).length;
  const loyalSubscribed = [...loyal].filter((address) => subscribed.has(address)).length;
  const tag = types.tags.find((item) => item.id === draft.tagId) ?? null;
  const tagged = tag ? [...types.members].filter(([, ids]) => ids.includes(tag.id)).map(([address]) => address) : [];
  const tagSubscribed = tagged.filter((address) => subscribed.has(address)).length;
  const audienceCount =
    draft.audience === "all" ? subscribed.size : draft.audience === "loyal" ? loyalSubscribed : draft.audience === "tag" ? tagSubscribed : chosenSubscribed;
  const ready = draft.subject.trim() !== "" && draft.body.trim() !== "" && audienceCount > 0;
  const sendAt = when === "later" && at.date && at.time ? istInstant(at.date, at.time) : null;
  const sample = { name: e.sampleName };
  const set = (patch: Partial<CampaignFields>) => {
    setDraft({ ...draft, ...patch });
    setProblem(null);
  };

  const persist = async (): Promise<Campaign> => {
    if (!dirty) return campaign;
    const next = await saveCampaign(campaign.id, draft);
    setLoad({ ...load, campaign: next });
    setDraft(fieldsOf(next));
    return next;
  };

  const save = async () => {
    setBusy("save");
    try {
      await persist();
      toast({ text: e.saved });
    } catch {
      toast({ text: content.common.error, tone: "error" });
    } finally {
      setBusy(null);
    }
  };

  const send = async () => {
    setAsking(null);
    setBusy("send");
    setProblem(null);
    try {
      await persist();
      const result = await api.sendCampaign(campaign.id, sendAt ? { at: sendAt } : {}, token);
      toast({
        text:
          result.status === "scheduled" && result.sendAt
            ? fillTemplate(e.scheduledToast, { time: formatDateTime(result.sendAt, "en", IST) })
            : fillTemplate(e.sentToast, { count: result.recipients }),
      });
      setAttempt((count) => count + 1);
    } catch (error) {
      setProblem(problemText(error, e));
    } finally {
      setBusy(null);
    }
  };

  const test = async () => {
    setBusy("test");
    setProblem(null);
    try {
      await persist();
      const result = await api.testCampaign(campaign.id, token);
      toast({ text: fillTemplate(e.testSent, { email: result.to || ownerEmail }) });
    } catch (error) {
      setProblem(problemText(error, e));
    } finally {
      setBusy(null);
    }
  };

  const cancel = async () => {
    setAsking(null);
    setBusy("cancel");
    try {
      const result = await api.cancelCampaign(campaign.id, token);
      toast({ text: result.status === "draft" ? e.unscheduled : e.stopped });
      setAttempt((count) => count + 1);
    } catch (error) {
      setProblem(problemText(error, e));
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    setAsking(null);
    setBusy("delete");
    try {
      await deleteCampaign(campaign.id);
      toast({ text: e.deleted });
      router.push("/dashboard/campaigns/");
    } catch {
      toast({ text: content.common.error, tone: "error" });
      setBusy(null);
    }
  };

  const preview = (
    <Panel title={e.preview} text={e.previewText}>
      <div className="mt-3 rounded-2xl border border-border bg-bg p-4">
        <p className="font-semibold text-fg">{fillTemplate(draft.subject, sample) || c.untitled}</p>
        <NoteView text={fillTemplate(draft.body, sample)} className="mt-3" />
      </div>
    </Panel>
  );

  return (
    <div className="space-y-5">
      {back}
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="min-w-0 font-display text-3xl font-semibold text-fg">{campaign.subject.trim() || c.untitled}</h1>
        <CampaignStatus status={campaign.status} labels={c} />
      </header>

      {!editable ? (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <div className="space-y-5">
            <Panel title={c.kinds[campaign.kind]} text={fillTemplate(e.locked, { status: c.statuses[campaign.status].toLowerCase() })}>
              <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {(
                  [
                    [c.stats.recipients, campaign.recipients],
                    [c.stats.sent, campaign.sent],
                    [c.stats.failed, campaign.failed],
                    [c.stats.unsubscribed, campaign.unsubscribed],
                  ] as const
                ).map(([label, value]) => (
                  <div key={label} className="rounded-2xl bg-subtle/70 p-3">
                    <dt className="text-xs font-medium text-muted">{label}</dt>
                    <dd className="mt-1 font-display text-xl font-semibold tabular-nums text-fg">{value}</dd>
                  </div>
                ))}
              </dl>
              {campaign.status === "scheduled" && campaign.sendAt ? <p className="mt-4 text-sm text-fg">{fillTemplate(c.goesAt, { time: formatDateTime(campaign.sendAt, "en", IST) })}</p> : null}
              {campaign.status === "sending" ? (
                <p role="status" className="mt-4 flex items-center gap-2 text-sm text-fg">
                  <Loader2 className="size-4 animate-spin text-accent-ink" aria-hidden />
                  {fillTemplate(e.progress, { done: campaign.sent + campaign.failed, count: campaign.recipients })}
                </p>
              ) : null}
              <div className="mt-5 flex flex-wrap gap-2">
                {campaign.status === "scheduled" ? (
                  <Button variant="secondary" onClick={cancel} disabled={busy !== null}>
                    {busy === "cancel" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                    {e.unschedule}
                  </Button>
                ) : null}
                {campaign.status === "sending" ? (
                  <Button variant="secondary" onClick={() => setAsking("stop")} disabled={busy !== null}>
                    <X className="size-4" aria-hidden />
                    {e.stop}
                  </Button>
                ) : null}
                {campaign.status === "cancelled" ? (
                  <Button variant="ghost" onClick={() => setAsking("delete")} disabled={busy !== null}>
                    <Trash2 className="size-4" aria-hidden />
                    {e.delete}
                  </Button>
                ) : null}
              </div>
              <AnimatePresence>
                {asking === "stop" ? <Ask text={e.stopConfirm} yes={e.yesStop} no={e.keep} onYes={cancel} onNo={() => setAsking(null)} danger /> : null}
                {asking === "delete" ? <Ask text={e.deleteConfirm} yes={e.yesDelete} no={e.keep} onYes={remove} onNo={() => setAsking(null)} danger /> : null}
              </AnimatePresence>
              {problem ? (
                <p role="alert" className="mt-3 text-sm text-rose-700 dark:text-rose-300">
                  {problem}
                </p>
              ) : null}
            </Panel>
            <p className="px-1 text-xs text-muted">{c.limit}</p>
          </div>
          {preview}
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <div className="space-y-5">
            <Panel title={e.kind}>
              <ChoiceChips label={e.kind} value={draft.kind} onChange={(kind) => set({ kind })} choices={KINDS.map((kind) => ({ value: kind, label: c.kinds[kind] }))} className="mt-3" />
            </Panel>

            <Panel title={e.body}>
              <div className="mt-3 space-y-4">
                <div>
                  <label htmlFor={ids.subject} className={labelClass}>
                    {e.subject}
                  </label>
                  <input id={ids.subject} value={draft.subject} maxLength={MAX_SUBJECT} onChange={(event) => set({ subject: event.target.value })} className={fieldClass} />
                  <p className={hintClass}>{e.subjectHint}</p>
                </div>
                <div>
                  <NoteField value={draft.body} onChange={(body) => set({ body })} language={language} onLanguage={setLanguage} placeholder={e.bodyPlaceholder} label={e.body} max={MAX_BODY} tall />
                  <p className={hintClass}>{e.bodyHint}</p>
                </div>
              </div>
            </Panel>

            <Panel title={e.audience}>
              <div className="mt-3">
                <ChoiceChips
                  label={e.audience}
                  value={draft.audience}
                  onChange={(audience) => set({ audience })}
                  choices={[
                    { value: "all", label: e.all },
                    { value: "loyal", label: e.loyal },
                    { value: "tag", label: e.tag },
                    { value: "chosen", label: e.chosen },
                  ]}
                />
              </div>
              {draft.audience === "all" ? (
                <p className="mt-3 text-sm text-fg">{fillTemplate(e.allCount, { count: subscribed.size })}</p>
              ) : draft.audience === "loyal" ? (
                <p className="mt-3 text-sm text-fg">{fillTemplate(e.loyalCount, { subscribed: loyalSubscribed, count: loyal.size })}</p>
              ) : draft.audience === "tag" ? (
                types.tags.length === 0 ? (
                  <p className="mt-3 text-sm text-muted">{e.noTags}</p>
                ) : (
                  <div className="mt-3 space-y-2">
                    <select
                      value={tag?.id ?? ""}
                      onChange={(event) => set({ tagId: event.target.value || null })}
                      aria-label={e.tagPick}
                      className={cn(fieldClass, "h-10 max-w-64")}
                    >
                      <option value="" disabled>
                        {e.tagNone}
                      </option>
                      {types.tags.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                    {tag ? (
                      <p className="text-sm text-fg">{fillTemplate(e.tagCount, { subscribed: tagSubscribed, count: tagged.length })}</p>
                    ) : campaign.audience === "tag" && campaign.tagId === null ? (
                      <p className="text-sm text-rose-700 dark:text-rose-300">{e.tagGone}</p>
                    ) : null}
                  </div>
                )
              ) : draft.chosen.length === 0 ? (
                <p className="mt-3 text-sm text-muted">
                  {e.chosenEmpty}{" "}
                  <Link href="/dashboard/clients/" className="font-semibold text-accent-ink hover:underline">
                    {e.pickMore}
                  </Link>
                </p>
              ) : (
                <>
                  <p className="mt-3 text-sm text-fg">{fillTemplate(e.chosenCount, { subscribed: chosenSubscribed, count: draft.chosen.length })}</p>
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {draft.chosen.map((address) => {
                      const on = subscribed.has(address.toLowerCase());
                      return (
                        <li key={address} className={cn("inline-flex items-center gap-1 rounded-full py-1 pl-3 pr-1 text-xs font-medium", on ? "bg-subtle text-fg" : "bg-subtle/60 text-muted line-through")}>
                          {address}
                          <button
                            type="button"
                            onClick={() => set({ chosen: draft.chosen.filter((item) => item !== address) })}
                            aria-label={fillTemplate(e.remove, { email: address })}
                            className="grid size-6 place-items-center rounded-full text-muted hover:bg-border hover:text-fg"
                          >
                            <X className="size-3.5" aria-hidden />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </Panel>

            <Panel title={e.when}>
              <div className="mt-3">
                <Segmented
                  label={e.when}
                  value={when}
                  onChange={setWhen}
                  options={[
                    { value: "now", label: e.now },
                    { value: "later", label: e.later },
                  ]}
                />
              </div>
              {when === "later" ? (
                <div className="mt-4 grid max-w-md grid-cols-2 gap-3">
                  <div>
                    <label htmlFor={ids.date} className={labelClass}>
                      {e.date}
                    </label>
                    <input id={ids.date} type="date" min={today || undefined} value={at.date} onChange={(event) => setAt({ ...at, date: event.target.value })} className={cn(fieldClass, "dark:[color-scheme:dark]")} />
                  </div>
                  <div>
                    <label htmlFor={ids.time} className={labelClass}>
                      {e.time}
                    </label>
                    <input id={ids.time} type="time" step={300} value={at.time} onChange={(event) => setAt({ ...at, time: event.target.value || istTime(Date.now()) })} className={cn(fieldClass, "dark:[color-scheme:dark]")} />
                  </div>
                </div>
              ) : null}
              <div className="mt-5 flex flex-wrap gap-2">
                <Button onClick={() => (when === "now" ? setAsking("send") : void send())} disabled={!ready || busy !== null || (when === "later" && !sendAt)}>
                  {busy === "send" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send className="size-4" aria-hidden />}
                  {busy === "send" ? e.sending : when === "now" ? fillTemplate(e.send, { count: audienceCount }) : e.schedule}
                </Button>
                <Button variant="secondary" onClick={test} disabled={busy !== null || !draft.subject.trim() || !draft.body.trim()}>
                  {busy === "test" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <TestTube2 className="size-4" aria-hidden />}
                  {e.test}
                </Button>
                <Button variant="ghost" onClick={() => setAsking("delete")} disabled={busy !== null}>
                  <Trash2 className="size-4" aria-hidden />
                  {e.delete}
                </Button>
              </div>
              <div className="mt-3 space-y-2">
                <AnimatePresence>
                  {asking === "send" ? (
                    <Ask text={fillTemplate(e.confirmSend, { subject: fillTemplate(draft.subject, sample), count: audienceCount })} yes={e.yesSend} no={e.notYet} onYes={send} onNo={() => setAsking(null)} />
                  ) : null}
                  {asking === "delete" ? <Ask text={e.deleteConfirm} yes={e.yesDelete} no={e.keep} onYes={remove} onNo={() => setAsking(null)} danger /> : null}
                </AnimatePresence>
                {problem ? (
                  <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
                    {problem}
                  </p>
                ) : null}
              </div>
              <p className="mt-4 text-xs text-muted">{c.limit}</p>
            </Panel>
          </div>
          <div className="lg:sticky lg:top-8">{preview}</div>
        </div>
      )}

      <SaveBar open={dirty && busy !== "send"} saving={busy === "save"} canSave onSave={save} onDiscard={() => setDraft(saved)} labels={content.common} />
    </div>
  );
}
