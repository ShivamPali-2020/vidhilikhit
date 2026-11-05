"use client";

import { Check, Loader2, PenLine, Quote, Sparkles } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useEffect, useEffectEvent, useId, useState, type FormEvent } from "react";
import { Button, ButtonLink } from "@/components/common/Button";
import { NativeSelect } from "@/components/common/form/NativeSelect";
import { fieldClass, hintClass, labelClass } from "@/components/common/form/styles";
import { EASE_OUT_SOFT } from "@/components/common/motion/presets";
import { fillTemplate } from "@/lib/format";
import { cleanHandle, SOCIAL_NAMES, SOCIAL_NETWORKS, type SocialNetwork } from "@/lib/reviews/social";
import { getSupabase } from "@/lib/supabase/client";
import { cn } from "@/lib/utils/cn";
import type { Locale, ReviewFormContent } from "@/types";

type ReviewFormCardProps = {
  content: ReviewFormContent;
  services: { slug: string; name: string }[];
  locale: Locale;
};

type Form = {
  name: string;
  place: string;
  service: string;
  text: string;
  reference: string;
  email: string;
  network: SocialNetwork;
  handle: string;
  showHandle: boolean;
  consent: boolean;
  website: string;
};
type Problem = "name" | "text" | "social" | "consent";

/** Fewer characters than this asks for a sentence or two more. */
const MIN_TEXT = 20;
const MAX_TEXT = 1500;
const EMPTY: Form = { name: "", place: "", service: "", text: "", reference: "", email: "", network: "instagram", handle: "", showHandle: false, consent: false, website: "" };

/**
 * The review form itself: name and town, the consultation, the client's own
 * words (with a count), an optional booking reference and private email, an
 * optional social account (shown with the review only if they tick the box),
 * and consent. A link from Siddhesh can fill the name, consultation and reference
 * (`?name=…&for=…&ref=…`). After sending, a thank-you that says the review
 * shows once it's approved. A hidden field catches bots.
 */
export function ReviewFormCard({ content, services, locale }: ReviewFormCardProps) {
  const ids = { name: useId(), place: useId(), service: useId(), text: useId(), reference: useId(), email: useId(), network: useId(), handle: useId() };
  const [form, setForm] = useState<Form>(EMPTY);
  const [tried, setTried] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error" | "busy">("idle");
  const [thanked, setThanked] = useState("");

  // A link from Siddhesh may fill in the name, the consultation and the booking reference.
  const readLink = useEffectEvent(() => {
    const params = new URLSearchParams(window.location.search);
    const service = params.get("for") ?? "";
    setForm((current) => ({
      ...current,
      name: (params.get("name") ?? "").slice(0, 60),
      service: services.some((item) => item.slug === service) ? service : "",
      reference: (params.get("ref") ?? "").slice(0, 12),
    }));
  });
  useEffect(() => {
    const frame = requestAnimationFrame(() => readLink());
    return () => cancelAnimationFrame(frame);
  }, []);

  const problems: Problem[] = [
    ...(form.name.trim() ? [] : (["name"] as const)),
    ...(form.text.trim().length >= MIN_TEXT ? [] : (["text"] as const)),
    ...(form.handle.trim() && !cleanHandle(form.network, form.handle) ? (["social"] as const) : []),
    ...(form.consent ? [] : (["consent"] as const)),
  ];
  /** The account as it will be saved ("@asha.patil" from a link too); null when none was typed. */
  const handle = cleanHandle(form.network, form.handle);
  const shown = (problem: Problem) => tried && problems.includes(problem);
  const set = (change: Partial<Form>) => setForm({ ...form, ...change });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (problems.length > 0) return;
    setState("sending");
    // A bot filled the hidden field: thank it and send nothing.
    if (form.website) {
      setThanked(form.name.trim());
      setState("sent");
      return;
    }
    try {
      const supabase = await getSupabase();
      const { error } = await supabase.rpc("submit_review", {
        p_name: form.name.trim(),
        p_text: form.text.trim(),
        p_lang: locale,
        p_service: form.service || null,
        p_place: form.place.trim() || null,
        p_email: form.email.trim() || null,
        p_reference: form.reference.trim() || null,
        p_consent: form.consent,
        p_social_network: handle ? form.network : null,
        p_social_handle: handle,
        p_social_public: Boolean(handle) && form.showHandle,
      });
      if (error) {
        setState(error.code === "54000" ? "busy" : "error");
        return;
      }
      setThanked(form.name.trim());
      setState("sent");
    } catch {
      setState("error");
    }
  };

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <div className="rounded-[2rem] border border-border bg-surface p-5 shadow-[0_30px_80px_-50px_rgb(var(--c-primary)/0.5)] sm:p-8">
        <AnimatePresence mode="wait" initial={false}>
          {state === "sent" ? (
            <m.div
              key="thanks"
              role="status"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.4, ease: EASE_OUT_SOFT }}
              className="py-6 text-center"
            >
              <m.span
                initial={{ scale: 0.6, rotate: -20 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: "spring", stiffness: 260, damping: 16 }}
                className="mx-auto grid size-16 place-items-center rounded-full bg-accent text-on-accent ring-8 ring-accent/15"
              >
                <Check className="size-8" aria-hidden />
              </m.span>
              <h2 className="mt-6 font-display text-2xl font-semibold text-fg">{fillTemplate(content.thanksTitle, { name: thanked })}</h2>
              <p className="mx-auto mt-2 max-w-md text-muted">{content.thanksText}</p>
              <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setForm({ ...EMPTY, name: form.name });
                    setTried(false);
                    setState("idle");
                  }}
                >
                  {content.again}
                </Button>
                <ButtonLink href="/" locale={locale}>
                  {content.home}
                </ButtonLink>
              </div>
            </m.div>
          ) : (
            <m.form key="form" onSubmit={submit} noValidate initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-5">
              <h2 className="flex items-center gap-2 font-display text-xl font-semibold text-fg">
                <PenLine className="size-5 text-accent-ink" aria-hidden />
                {content.title}
              </h2>
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor={ids.name} className={labelClass}>
                    {content.name}
                  </label>
                  <input
                    id={ids.name}
                    value={form.name}
                    maxLength={60}
                    autoComplete="name"
                    onChange={(event) => set({ name: event.target.value })}
                    aria-invalid={shown("name") || undefined}
                    aria-describedby={`${ids.name}-hint`}
                    className={fieldClass}
                  />
                  <p id={`${ids.name}-hint`} className={cn(hintClass, shown("name") && "text-red-700 dark:text-red-300")}>
                    {shown("name") ? content.required : content.nameHint}
                  </p>
                </div>
                <div>
                  <label htmlFor={ids.place} className={labelClass}>
                    {content.place}
                  </label>
                  <input id={ids.place} value={form.place} maxLength={60} autoComplete="address-level2" onChange={(event) => set({ place: event.target.value })} className={fieldClass} />
                </div>
              </div>
              <div>
                <label htmlFor={ids.service} className={labelClass}>
                  {content.service}
                </label>
                <NativeSelect
                  className="mt-1.5"
                  label={content.service}
                  value={form.service}
                  placeholder={content.servicePlaceholder}
                  options={services.map((service) => ({ value: service.slug, label: service.name }))}
                  onChange={(service) => set({ service })}
                />
              </div>
              <div>
                <span className="flex items-end justify-between gap-3">
                  <label htmlFor={ids.text} className={labelClass}>
                    {content.text}
                  </label>
                  <span className={cn("text-xs tabular-nums", form.text.length > MAX_TEXT ? "text-red-700 dark:text-red-300" : "text-muted")}>
                    {form.text.length}/{MAX_TEXT}
                  </span>
                </span>
                <textarea
                  id={ids.text}
                  value={form.text}
                  rows={6}
                  maxLength={MAX_TEXT}
                  placeholder={content.textPlaceholder}
                  onChange={(event) => set({ text: event.target.value })}
                  aria-invalid={shown("text") || undefined}
                  aria-describedby={`${ids.text}-hint`}
                  className={cn(fieldClass, "resize-y leading-relaxed")}
                />
                <p id={`${ids.text}-hint`} className={cn(hintClass, shown("text") && "text-red-700 dark:text-red-300")}>
                  {shown("text") ? content.tooShort : content.textHint}
                </p>
              </div>
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor={ids.reference} className={labelClass}>
                    {content.reference}
                  </label>
                  <input
                    id={ids.reference}
                    value={form.reference}
                    maxLength={12}
                    placeholder="VL-7K3Q9M"
                    autoCapitalize="characters"
                    onChange={(event) => set({ reference: event.target.value.toUpperCase() })}
                    aria-describedby={`${ids.reference}-hint`}
                    className={cn(fieldClass, "font-mono uppercase")}
                  />
                  <p id={`${ids.reference}-hint`} className={hintClass}>
                    {content.referenceHint}
                  </p>
                </div>
                <div>
                  <label htmlFor={ids.email} className={labelClass}>
                    {content.email}
                  </label>
                  <input
                    id={ids.email}
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    value={form.email}
                    maxLength={254}
                    onChange={(event) => set({ email: event.target.value })}
                    aria-describedby={`${ids.email}-hint`}
                    className={fieldClass}
                  />
                  <p id={`${ids.email}-hint`} className={hintClass}>
                    {content.emailHint}
                  </p>
                </div>
              </div>
              <fieldset className="rounded-2xl border border-border p-4">
                <legend className="px-1 text-sm font-medium text-fg">{content.social}</legend>
                <div className="grid gap-4 sm:grid-cols-[11rem_minmax(0,1fr)]">
                  <div>
                    <label htmlFor={ids.network} className={labelClass}>
                      {content.socialNetwork}
                    </label>
                    <NativeSelect
                      className="mt-1.5"
                      label={content.socialNetwork}
                      value={form.network}
                      options={SOCIAL_NETWORKS.map((network) => ({ value: network, label: SOCIAL_NAMES[network] }))}
                      onChange={(network) => set({ network: network as SocialNetwork })}
                    />
                  </div>
                  <div>
                    <label htmlFor={ids.handle} className={labelClass}>
                      {content.socialHandle}
                    </label>
                    <input
                      id={ids.handle}
                      value={form.handle}
                      maxLength={200}
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      placeholder="@asha.patil"
                      onChange={(event) => set({ handle: event.target.value })}
                      aria-invalid={shown("social") || undefined}
                      aria-describedby={`${ids.handle}-hint`}
                      className={fieldClass}
                    />
                    <p id={`${ids.handle}-hint`} className={cn(hintClass, shown("social") && "text-red-700 dark:text-red-300")}>
                      {shown("social") ? content.socialInvalid : handle && handle !== form.handle.trim() ? `${SOCIAL_NAMES[form.network]} · @${handle}` : content.socialHandleHint}
                    </p>
                  </div>
                </div>
                <AnimatePresence initial={false}>
                  {handle ? (
                    <m.label
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="mt-3 flex cursor-pointer items-start gap-3 overflow-hidden"
                    >
                      <input type="checkbox" checked={form.showHandle} onChange={(event) => set({ showHandle: event.target.checked })} className="mt-1 size-4 shrink-0 accent-primary" />
                      <span className="text-sm text-fg">
                        {content.socialPublic}
                        <span className="block text-xs text-muted">{content.socialPublicHint}</span>
                      </span>
                    </m.label>
                  ) : null}
                </AnimatePresence>
              </fieldset>
              {/* Bots fill every field; people never see this one. */}
              <input
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                aria-hidden
                value={form.website}
                onChange={(event) => set({ website: event.target.value })}
                className="absolute -left-[9999px] size-px opacity-0"
              />
              <div>
                <label className={cn("flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-colors", shown("consent") ? "border-red-600/60" : "border-border", form.consent && "border-accent-ink/40 bg-accent/[0.06]")}>
                  <input type="checkbox" checked={form.consent} onChange={(event) => set({ consent: event.target.checked })} className="mt-1 size-4 shrink-0 accent-primary" />
                  <span className="text-sm text-fg">{content.consent}</span>
                </label>
                {shown("consent") ? <p className="mt-1.5 text-xs text-red-700 dark:text-red-300">{content.consentRequired}</p> : null}
              </div>
              {state === "error" || state === "busy" ? (
                <p role="alert" className="rounded-2xl bg-red-600/10 px-4 py-3 text-sm text-red-800 dark:text-red-200">
                  {state === "busy" ? content.busy : content.error}
                </p>
              ) : null}
              <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={state === "sending"}>
                {state === "sending" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Sparkles className="size-4" aria-hidden />}
                {state === "sending" ? content.sending : content.submit}
              </Button>
            </m.form>
          )}
        </AnimatePresence>
      </div>

      <aside className="relative overflow-hidden rounded-[2rem] bg-brand-indigo p-6 text-brand-ivory sm:p-8">
        <Quote className="absolute -right-4 -top-4 size-32 rotate-12 fill-current text-brand-gold/10" aria-hidden />
        <ul className="relative space-y-4">
          {content.promise.map((line) => (
            <li key={line} className="flex gap-3 text-sm leading-relaxed">
              <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-brand-gold text-brand-indigo">
                <Check className="size-3.5" aria-hidden />
              </span>
              {line}
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
