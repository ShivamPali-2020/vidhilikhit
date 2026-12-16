"use client";

import { ArrowLeft, Loader2, RotateCw, Send, TestTube2, Trash2, X } from "lucide-react";
import { AnimatePresence } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { Button } from "@/components/common/Button";
import { fieldClass, hintClass, labelClass } from "@/components/common/form/styles";
import { getPublicEnv } from "@/config/env";
import { siteConfig } from "@/config/site.config";
import { ApiError, api } from "@/lib/api/client";
import { PictureProblem, uploadCampaignPicture } from "@/lib/dashboard/campaign-media";
import { istDate, istInstant, istTime } from "@/lib/dashboard/hours";
import { useDebounced } from "@/hooks/use-debounced";
import { loadClientTypes } from "@/lib/dashboard/client-types-data";
import { deleteCampaign, loadAudienceSummary, loadCampaign, saveCampaign, setSubscription, type CampaignFields } from "@/lib/dashboard/marketing-data";
import { fillTemplate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { AudienceSummary, Campaign, CampaignKind, CampaignSend, ClientTypes, TestCampaignResponse, WritingLanguage } from "@/types";
import type { DashboardContent } from "../dashboard.schema";
import { useDashboard } from "../DashboardShell";
import { NoteField } from "../notes/NoteField";
import type { RichTools } from "../notes/NoteEditor";
import { IST } from "../parts";
import { BackLink, ChoiceChips, Panel, Segmented } from "../ui/controls";
import { CampaignAudience } from "./CampaignAudience";
import { CampaignFiles } from "./CampaignFiles";
import { CampaignPreview } from "./CampaignPreview";
import { CampaignRecipients } from "./CampaignRecipients";
import { CampaignResults } from "./CampaignResults";
import { CampaignTemplates } from "./CampaignTemplates";
import { TestDelivery } from "./TestDelivery";
import { SaveBar } from "../ui/SaveBar";
import { Ask } from "../ui/Ask";
import { useToast } from "../ui/Toaster";
import { CampaignStatus } from "./CampaignsPage";

type Load = { status: "loading" } | { status: "missing" } | { status: "error" } | { status: "ready"; campaign: Campaign; types: ClientTypes };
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

/**
 * The backend's refusal in the owner's words, as exact as it can be: the
 * email service's own reason for a failed test, a missing file by name, a
 * backend that doesn't know campaigns yet (not deployed), or no connection.
 */
const problemText = (error: unknown, labels: Labels) => {
  const p = labels.problems;
  if (error instanceof ApiError) {
    if (error.code === "email_failed") return fillTemplate(p.email_failed, { reason: error.message });
    if (error.code === "file_missing") return error.message || p.file_missing;
    if (error.code === "not_found" && error.message.startsWith("No route")) return p.not_deployed;
    const known = p[error.code as keyof typeof p];
    return known ?? `${p.other} (${error.message})`;
  }
  // fetch itself failed: offline, or the backend can't be reached.
  if (error instanceof TypeError) return p.offline;
  return p.other;
};

/**
 * One campaign (`/dashboard/campaign/?id=…`, owners). A draft: what it is,
 * the subject and the email (the notes editor; `{name}` becomes each
 * client's first name), who gets it (everyone subscribed, the Loyal clients
 * who are, a tag's clients or clients picked by hand: those two whether or
 * not they said yes, never anyone who unsubscribed), now or at a time, a test
 * to the owner, and a preview. Saved with the save bar; sending saves first. Once scheduled or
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
  /** The templates were used or passed over (shown while a new draft is empty). */
  const [blank, setBlank] = useState(false);
  /** The last test email: its sender, and the email service's id to follow what became of it. */
  const [tested, setTested] = useState<TestCampaignResponse | null>(null);
  /** Once it's gone out: the client whose own email the preview shows (`?to=` opens with one), or null for the email everyone got. */
  const [viewing, setViewing] = useState<CampaignSend | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const previewBox = useRef<HTMLDivElement>(null);

  const readAddress = useEffectEvent(() => {
    const params = new URLSearchParams(window.location.search);
    const value = params.get("id");
    setTo(params.get("to"));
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
    Promise.all([loadCampaign(id), loadClientTypes()]).then(
      ([campaign, types]) => {
        if (!active) return;
        if (!campaign) return setLoad({ status: "missing" });
        setLoad({ status: "ready", campaign, types });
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

  // Who the draft's audience reaches, from the database (the rules it sends by), once the choice settles;
  // asked again after a client agrees or a tag changes here.
  const [summary, setSummary] = useState<{ key: string; value: AudienceSummary } | null>(null);
  const [audienceVersion, setAudienceVersion] = useState(0);
  const audienceKey = useDebounced(draft ? JSON.stringify([draft.audience, draft.tagId, draft.chosen, audienceVersion]) : "", 250);
  useEffect(() => {
    if (!audienceKey) return;
    let active = true;
    const [audience, tagId, chosen] = JSON.parse(audienceKey) as [Campaign["audience"], string | null, string[]];
    loadAudienceSummary({ audience, tagId, chosen }).then(
      (value) => active && setSummary({ key: audienceKey, value }),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [audienceKey]);

  // The counts move while it goes out.
  const sending = load.status === "ready" && load.campaign.status === "sending";
  useEffect(() => {
    if (!sending) return;
    const timer = window.setInterval(() => setAttempt((count) => count + 1), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [sending]);

  const back = <BackLink href="/dashboard/campaigns/" label={e.back} />;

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

  const { campaign } = load;
  const editable = campaign.status === "draft";
  const saved = fieldsOf(campaign);
  const dirty = editable && !sameFields(saved, draft);
  /** How many get it: the latest answer while a new one is asked; ready to send only once it's for this choice. */
  const audienceCount = summary?.value.getting ?? 0;
  const counted = summary !== null && summary.key === audienceKey && audienceKey === JSON.stringify([draft.audience, draft.tagId, draft.chosen, audienceVersion]);
  const empty = !draft.subject.trim() && !draft.body.trim();
  const ready = draft.subject.trim() !== "" && draft.body.trim() !== "" && counted && audienceCount > 0;
  const site = getPublicEnv().siteUrl;
  /** The editor's pictures (stored for this campaign) and buttons' quick links ("{lang}": each client's language). */
  const rich: RichTools = {
    uploadImage: (file) => uploadCampaignPicture(campaign.id, file),
    links: [
      { label: e.links.book, href: `${site}/{lang}/services/` },
      { label: e.links.kundli, href: `${site}/{lang}/kundli/` },
      { label: e.links.whatsapp, href: `https://wa.me/${siteConfig.contact.whatsapp}` },
      { label: e.links.website, href: `${site}/{lang}/` },
    ],
    onImageError: (error) =>
      toast({
        text: error instanceof PictureProblem ? (error.kind === "tooBig" ? content.writing.rich.pictureTooBig : content.writing.rich.pictureUnreadable) : content.writing.rich.pictureFailed,
        tone: "error",
      }),
  };
  /** A client agreed another way: subscribed now (by an owner), and counted again. */
  const agreed = async (address: string) => {
    try {
      await setSubscription(address, true);
      const name = summary?.value.unasked.find((person) => person.email === address)?.name || address;
      setAudienceVersion((version) => version + 1);
      toast({ text: fillTemplate(e.added, { name }) });
    } catch {
      toast({ text: content.common.error, tone: "error" });
    }
  };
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
    setTested(null);
    try {
      await persist();
      const result = await api.testCampaign(campaign.id, token);
      setTested(result);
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

  // A recipient's name: as their email greeted them, else as they booked or subscribed.
  const nameOf = (send: CampaignSend) => send.name ?? "";
  const r = e.recipients;
  const see = (send: CampaignSend | null) => {
    setViewing(send);
    // On phones the email is above the list: bring it into view.
    if (send && window.matchMedia("(max-width: 1279px)").matches) {
      const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      requestAnimationFrame(() => previewBox.current?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" }));
    }
  };

  // Once sent or scheduled, the preview is the email itself: what went out (or will), when and to how many, or one client's own copy.
  const went = campaign.finishedAt ?? campaign.startedAt;
  const shownAs =
    viewing && !editable
      ? {
          title: fillTemplate(r.theirEmail, { name: nameOf(viewing) || viewing.email }),
          text: fillTemplate(viewing.sentAt ? r.theirEmailText : r.theirEmailFailed, {
            email: viewing.email,
            language: content.booking.languages[viewing.locale ?? "en"],
            time: viewing.sentAt ? formatDateTime(viewing.sentAt, "en", IST) : "",
          }),
          recipient: { name: viewing.name ?? "", locale: viewing.locale ?? "en", picked: viewing.picked },
        }
      : campaign.status === "scheduled" && campaign.sendAt
        ? { title: e.scheduledEmail, text: fillTemplate(e.scheduledEmailText, { time: formatDateTime(campaign.sendAt, "en", IST) }) }
        : campaign.status !== "draft" && went
          ? { title: e.sentEmail, text: fillTemplate(e.sentEmailText, { count: campaign.sent, time: formatDateTime(went, "en", IST) }) }
          : {};
  const preview = (
    <CampaignPreview
      subject={draft.subject}
      body={draft.body}
      kind={draft.kind}
      files={campaign.attachments.map((file) => file.name)}
      labels={e}
      untitled={c.untitled}
      {...shownAs}
    />
  );
  const files = (
    <CampaignFiles
      campaignId={campaign.id}
      files={campaign.attachments}
      editable={editable}
      onChange={(attachments) => setLoad({ ...load, campaign: { ...campaign, attachments } })}
      labels={e.files}
    />
  );

  return (
    <div className="space-y-5">
      {back}
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="min-w-0 font-display text-3xl font-semibold text-fg">{campaign.subject.trim() || c.untitled}</h1>
        <CampaignStatus status={campaign.status} labels={c} />
      </header>

      {!editable ? (
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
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
                {campaign.status === "cancelled" && campaign.sent === 0 && campaign.failed === 0 ? (
                  <Button variant="ghost" onClick={() => setAsking("delete")} disabled={busy !== null}>
                    <Trash2 className="size-4" aria-hidden />
                    {e.delete}
                  </Button>
                ) : null}
              </div>
              {campaign.status === "cancelled" && (campaign.sent > 0 || campaign.failed > 0) ? <p className="mt-3 text-xs text-muted">{e.noDeleteSent}</p> : null}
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
            {campaign.status === "scheduled" ? null : <CampaignResults campaignId={campaign.id} words={content.marketing} />}
            <CampaignRecipients campaign={campaign} nameOf={nameOf} selected={viewing?.email ?? null} onSelect={see} initial={to} labels={r} />
            {files}
            <p className="px-1 text-xs text-muted">{c.limit}</p>
          </div>
          {/* The email first on phones: it's what an owner opens a sent campaign to see. */}
          <div ref={previewBox} className="order-first scroll-mt-4 space-y-2 xl:sticky xl:top-8 xl:order-none xl:self-start">
            {viewing ? (
              <button
                type="button"
                onClick={() => setViewing(null)}
                className="inline-flex items-center gap-1.5 rounded-full px-1 text-sm font-semibold text-accent-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <ArrowLeft className="size-4" aria-hidden />
                {r.everyone}
              </button>
            ) : null}
            {preview}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <div className="space-y-5">
            {empty && !blank ? (
              <CampaignTemplates
                labels={e}
                onPick={(template) => {
                  set(template);
                  setBlank(true);
                }}
                onBlank={() => setBlank(true)}
              />
            ) : null}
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
                  <NoteField value={draft.body} onChange={(body) => set({ body })} language={language} onLanguage={setLanguage} placeholder={e.bodyPlaceholder} label={e.body} max={MAX_BODY} tall rich={rich} />
                  <p className={hintClass}>{e.bodyHint}</p>
                  <p className={hintClass}>{e.pictureHint}</p>
                </div>
              </div>
            </Panel>

            {files}

            <CampaignAudience
              draft={draft}
              set={set}
              types={load.types}
              summary={summary?.value ?? null}
              onTypes={(types) => {
                setLoad({ ...load, types });
                setAudienceVersion((version) => version + 1);
              }}
              tagGone={campaign.audience === "tag" && campaign.tagId === null}
              onAgreed={agreed}
              labels={e}
            />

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
                <div className="mt-4 grid max-w-md grid-cols-1 gap-3 sm:grid-cols-2">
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
                  {busy === "send" ? e.sending : when === "now" ? fillTemplate(e.send, { count: audienceCount.toLocaleString("en-IN") }) : e.schedule}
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
                    <Ask text={fillTemplate(e.confirmSend, { subject: fillTemplate(draft.subject, sample), count: audienceCount.toLocaleString("en-IN") })} yes={e.yesSend} no={e.notYet} onYes={send} onNo={() => setAsking(null)} />
                  ) : null}
                  {asking === "delete" ? <Ask text={e.deleteConfirm} yes={e.yesDelete} no={e.keep} onYes={remove} onNo={() => setAsking(null)} danger /> : null}
                </AnimatePresence>
                {problem ? (
                  <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
                    {problem}
                  </p>
                ) : null}
                {tested ? <TestDelivery key={tested.messageId ?? "none"} sent={tested} token={token} labels={e.delivery} /> : null}
              </div>
              <p className="mt-4 text-xs text-muted">{c.limit}</p>
            </Panel>
          </div>
          <div className="xl:sticky xl:top-8 xl:self-start">{preview}</div>
        </div>
      )}

      <SaveBar open={dirty && busy !== "send"} saving={busy === "save"} canSave onSave={save} onDiscard={() => setDraft(saved)} labels={content.common} />
    </div>
  );
}
