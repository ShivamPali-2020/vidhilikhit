"use client";

import { ChevronDown, Mail, Plus, RotateCw, Users, X } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { buttonClasses, Button } from "@/components/common/Button";
import { PhoneField } from "@/components/common/form/PhoneField";
import { fieldClass, labelClass } from "@/components/common/form/styles";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";
import { baseSiteConfig } from "@/config/site.config";
import { applySiteSettings, SOCIAL_PLATFORMS, validProfileUrl, type SiteSettingsDoc, type SocialPlatform } from "@/lib/content/site-settings";
import { loadDocuments, saveDraft } from "@/lib/dashboard/content-data";
import { completePhone, phoneCountry, phoneDraft } from "@/lib/phone/phone";
import { cn } from "@/lib/utils/cn";
import type { ContentDocument, PhoneDraft } from "@/types";
import { CalendarCard } from "../CalendarCard";
import { GatewayHealth } from "./GatewayHealth";
import { HowClientsBook } from "./HowClientsBook";
import { useDashboard } from "../DashboardShell";
import { usePublish } from "../publish/PublishProvider";
import { Panel } from "../ui/controls";
import { SaveBar } from "../ui/SaveBar";
import { useToast } from "../ui/Toaster";

const SITE_KEY = "site";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Social = { id: number; platform: SocialPlatform; url: string };
type Form = {
  phone: PhoneDraft;
  whatsapp: PhoneDraft;
  sameAsPhone: boolean;
  email: string;
  street: string;
  city: string;
  region: string;
  postalCode: string;
  social: Social[];
};
type Load = { status: "loading" } | { status: "error" } | { status: "ready"; document: ContentDocument | null; saved: Form };

let socialIds = 0;

/** The form for the details in force (the seed with the saved draft laid over it). */
const formFrom = (draft: unknown): Form => {
  const site = applySiteSettings(baseSiteConfig, draft);
  const { contact } = site;
  return {
    phone: phoneDraft(contact.phoneE164),
    whatsapp: phoneDraft(`+${contact.whatsapp}`),
    sameAsPhone: contact.phoneE164 === `+${contact.whatsapp}`,
    email: contact.email,
    street: contact.address.street,
    city: contact.address.city,
    region: contact.address.region,
    postalCode: contact.address.postalCode,
    social: site.social.map((item) => ({ id: (socialIds += 1), platform: item.platform as SocialPlatform, url: item.url })),
  };
};

/** "+91 98765 43210": the number as the phone field formats it for its country. */
const shown = (e164: string) => {
  const draft = phoneDraft(e164);
  return `+${phoneCountry(draft.country)[1]} ${draft.number}`;
};

/** The smallest `site` document that turns the seed into the form. */
const docFrom = (form: Form): SiteSettingsDoc => {
  const base = baseSiteConfig;
  const phone = completePhone(form.phone) || base.contact.phoneE164;
  const whatsapp = form.sameAsPhone ? phone : completePhone(form.whatsapp) || `+${base.contact.whatsapp}`;
  const address: NonNullable<NonNullable<SiteSettingsDoc["contact"]>["address"]> = {};
  for (const field of ["street", "city", "region", "postalCode"] as const) {
    if (form[field].trim() !== base.contact.address[field]) address[field] = form[field].trim();
  }
  const contact: NonNullable<SiteSettingsDoc["contact"]> = {
    ...(phone !== base.contact.phoneE164 ? { phone, phoneDisplay: shown(phone) } : {}),
    ...(whatsapp !== `+${base.contact.whatsapp}` ? { whatsapp } : {}),
    ...(form.email.trim() !== base.contact.email ? { email: form.email.trim() } : {}),
    ...(Object.keys(address).length > 0 ? { address } : {}),
  };
  const social = form.social.filter((item) => item.url.trim()).map(({ platform, url }) => ({ platform, url: url.trim() }));
  return {
    ...(Object.keys(contact).length > 0 ? { contact } : {}),
    ...(JSON.stringify(social) !== JSON.stringify(base.social) ? { social } : {}),
  };
};

const comparable = (form: Form) => JSON.stringify(docFrom(form));

/** A labelled text field. */
function Field({ label, value, onChange, invalid, hint, ...rest }: { label: string; value: string; onChange: (value: string) => void; invalid?: boolean; hint?: string } & Omit<React.ComponentProps<"input">, "value" | "onChange">) {
  const id = useId();
  return (
    <label className="block min-w-0" htmlFor={id}>
      <span className={labelClass}>{label}</span>
      <input id={id} value={value} onChange={(event) => onChange(event.target.value)} aria-invalid={invalid || undefined} className={fieldClass} {...rest} />
      {hint ? <span className={cn("mt-1.5 block text-xs", invalid ? "text-rose-700 dark:text-rose-300" : "text-muted")}>{hint}</span> : null}
    </label>
  );
}

/**
 * Settings (`/dashboard/settings/`): how clients reach Siddhesh - phone,
 * WhatsApp, email, address and social profiles - saved as
 * a draft and shown on the website after Publish; the Google Calendar
 * connection; and a pointer to the Team page for booking emails.
 */
export function SettingsPage() {
  const { content } = useDashboard();
  const t = content.settings;
  const toast = useToast();
  const { refresh: refreshPublish, setSheetOpen } = usePublish();
  const phoneId = useId();
  const whatsappId = useId();
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);

  useEffect(() => {
    let active = true;
    loadDocuments([SITE_KEY]).then(
      ([document]) => {
        if (!active) return;
        const saved = formFrom(document?.draft ?? {});
        setLoad({ status: "ready", document: document ?? null, saved });
        setForm(saved);
      },
      () => active && setLoad({ status: "error" }),
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  const header = (
    <header className="lg:shrink-0">
      <h1 className="font-display text-3xl font-semibold text-fg">{t.title}</h1>
      <p className="mt-1 max-w-2xl text-muted">{t.text}</p>
    </header>
  );

  if (load.status !== "ready" || !form) {
    return (
      <div className="space-y-6">
        {header}
        {load.status === "error" ? (
          <div role="alert" className="rounded-3xl border border-border bg-surface p-6 text-center">
            <p className="text-fg">{content.gate.error}</p>
            <Button variant="secondary" className="mt-4" onClick={() => setAttempt((count) => count + 1)}>
              <RotateCw className="size-4" aria-hidden />
              {content.gate.retry}
            </Button>
          </div>
        ) : (
          <p role="status" className="py-16 text-center text-muted">
            {t.loading}
          </p>
        )}
      </div>
    );
  }

  const set = (change: Partial<Form>) => setForm({ ...form, ...change });
  const dirty = comparable(form) !== comparable(load.saved);
  const phoneOk = Boolean(completePhone(form.phone));
  const whatsappOk = form.sameAsPhone || Boolean(completePhone(form.whatsapp));
  const emailOk = EMAIL.test(form.email.trim());
  const socialOk = (item: Social) => !item.url.trim() || validProfileUrl(item.url.trim());
  const addressOk = [form.street, form.city, form.region, form.postalCode].every((value) => value.trim().length > 0);
  const valid = phoneOk && whatsappOk && emailOk && addressOk && form.social.every(socialOk);

  const save = async () => {
    setTried(true);
    if (!valid) return;
    setSaving(true);
    try {
      const document = await saveDraft(SITE_KEY, docFrom(form));
      const saved = formFrom(document.draft);
      setLoad({ status: "ready", document, saved });
      setForm(saved);
      setTried(false);
      refreshPublish();
      toast({ text: t.saved, action: { label: content.publish.short, run: () => setSheetOpen(true) } });
    } catch {
      toast({ text: content.common.error, tone: "error" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 lg:flex lg:h-[calc(100dvh-9rem)] lg:flex-col lg:overflow-hidden">
      {header}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:min-h-0 lg:flex-1 lg:items-stretch lg:overflow-hidden">
        <div className="space-y-6 lg:min-h-0 lg:overflow-y-auto lg:pr-1">
          <Panel title={t.business}>
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="min-w-0">
                <label htmlFor={phoneId} className={labelClass}>
                  {t.phone}
                </label>
                <PhoneField id={phoneId} value={form.phone} onChange={(phone) => set({ phone })} labels={content.phone} locale="en" showErrors={tried} />
              </div>
              <div className="min-w-0">
                <label htmlFor={whatsappId} className={labelClass}>
                  {t.whatsapp}
                </label>
                {form.sameAsPhone ? (
                  <p className="mt-1.5 flex h-12 items-center rounded-2xl border border-dashed border-border px-4 text-sm text-muted">{t.sameAsPhone}</p>
                ) : (
                  <PhoneField id={whatsappId} value={form.whatsapp} onChange={(whatsapp) => set({ whatsapp })} labels={content.phone} locale="en" showErrors={tried} />
                )}
                <label className="mt-2 inline-flex cursor-pointer items-center gap-2 text-sm text-fg">
                  <input
                    type="checkbox"
                    checked={form.sameAsPhone}
                    onChange={(event) => set({ sameAsPhone: event.target.checked, whatsapp: event.target.checked ? form.phone : form.whatsapp })}
                    className="size-4 rounded border-border accent-primary"
                  />
                  {t.sameAsPhone}
                </label>
              </div>
              <div className="sm:col-span-2">
                <Field
                  label={t.email}
                  type="email"
                  inputMode="email"
                  value={form.email}
                  onChange={(email) => set({ email })}
                  invalid={tried && !emailOk}
                  hint={tried && !emailOk ? t.emailInvalid : undefined}
                />
              </div>
            </div>
            <fieldset className="mt-6">
              <legend className="font-semibold text-fg">{t.address}</legend>
              <div className="mt-3 grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_8rem]">
                <div className="sm:col-span-3">
                  <Field label={t.street} value={form.street} maxLength={120} onChange={(street) => set({ street })} invalid={tried && !form.street.trim()} />
                </div>
                <Field label={t.city} value={form.city} maxLength={60} onChange={(city) => set({ city })} invalid={tried && !form.city.trim()} />
                <Field label={t.region} value={form.region} maxLength={60} onChange={(region) => set({ region })} invalid={tried && !form.region.trim()} />
                <Field label={t.postalCode} value={form.postalCode} maxLength={12} inputMode="numeric" onChange={(postalCode) => set({ postalCode })} invalid={tried && !form.postalCode.trim()} />
              </div>
            </fieldset>
          </Panel>

          <Panel title={t.social} text={t.socialText}>
            <ul className="space-y-2">
              <AnimatePresence initial={false}>
                {form.social.map((item) => (
                  <m.li
                    key={item.id}
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: 16, transition: { duration: 0.15 } }}
                    transition={{ duration: 0.25, ease: EASE_OUT_SOFT }}
                    className="flex flex-wrap items-start gap-2 sm:flex-nowrap"
                  >
                    <span className="relative w-full sm:w-44">
                      <select
                        aria-label={t.platform}
                        value={item.platform}
                        onChange={(event) =>
                          set({ social: form.social.map((row) => (row.id === item.id ? { ...row, platform: event.target.value as SocialPlatform } : row)) })
                        }
                        className="h-12 w-full cursor-pointer appearance-none rounded-2xl border border-border bg-bg pl-4 pr-8 text-base text-fg focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40 dark:[color-scheme:dark]"
                      >
                        {SOCIAL_PLATFORMS.map((platform) => (
                          <option key={platform} value={platform}>
                            {t.platforms[platform]}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <input
                        type="url"
                        inputMode="url"
                        aria-label={t.url}
                        value={item.url}
                        placeholder={t.urlPlaceholder}
                        onChange={(event) => set({ social: form.social.map((row) => (row.id === item.id ? { ...row, url: event.target.value } : row)) })}
                        aria-invalid={(tried && !socialOk(item)) || undefined}
                        className={cn(fieldClass, "mt-0")}
                      />
                      {tried && !socialOk(item) ? <span className="mt-1 block text-xs text-rose-700 dark:text-rose-300">{t.urlInvalid}</span> : null}
                    </span>
                    <button
                      type="button"
                      onClick={() => set({ social: form.social.filter((row) => row.id !== item.id) })}
                      aria-label={t.removeSocial}
                      className="grid size-12 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-rose-600/10 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent dark:hover:text-rose-300"
                    >
                      <X className="size-4" aria-hidden />
                    </button>
                  </m.li>
                ))}
              </AnimatePresence>
            </ul>
            {form.social.length < SOCIAL_PLATFORMS.length ? (
              <button
                type="button"
                onClick={() =>
                  set({
                    social: [
                      ...form.social,
                      { id: (socialIds += 1), platform: SOCIAL_PLATFORMS.find((platform) => !form.social.some((row) => row.platform === platform)) ?? "instagram", url: "" },
                    ],
                  })
                }
                className="mt-3 inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <Plus className="size-4" aria-hidden />
                {t.addSocial}
              </button>
            ) : null}
          </Panel>
        </div>

        <div className="space-y-6 lg:min-h-0 lg:overflow-y-auto lg:pr-1">
          <HowClientsBook />
          <GatewayHealth />
          <CalendarCard />
          <section className="rounded-3xl border border-border bg-surface p-5">
            <div className="flex items-start gap-3">
              <Mail className="mt-0.5 size-5 shrink-0 text-accent-ink" aria-hidden />
              <div className="min-w-0">
                <h2 className="font-semibold text-fg">{t.emails}</h2>
                <p className="mt-0.5 text-sm text-muted">{t.emailsText}</p>
              </div>
            </div>
            <Link href="/dashboard/team/" className={cn(buttonClasses({ variant: "secondary" }), "mt-4")}>
              <Users className="size-4" aria-hidden />
              {t.emailsLink}
            </Link>
          </section>
        </div>
      </div>
      <SaveBar open={dirty} saving={saving} canSave onSave={save} onDiscard={() => setForm(load.saved)} labels={content.common} />
    </div>
  );
}
