"use client";

import { Check, Loader2 } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/common/Button";
import { PhoneField } from "@/components/common/form/PhoneField";
import { fieldClass, hintClass, labelClass } from "@/components/common/form/styles";
import { looksLikeEmail } from "@/lib/account/auth";
import { api } from "@/lib/api/client";
import { fillTemplate } from "@/lib/format";
import { completePhone, emptyPhone, phoneDraft } from "@/lib/phone/phone";
import type { ClientSummary } from "@/types";
import { useDashboard } from "../DashboardShell";
import { Notice } from "../parts";
import { ChoiceChips } from "../ui/controls";
import { useToast } from "../ui/Toaster";

const LOCALES = ["en", "hi", "mr"] as const;
type ClientLocale = (typeof LOCALES)[number];

const errorClass = "mt-1.5 text-xs text-red-700 dark:text-red-300";

/**
 * Owners: a client's name, email, WhatsApp number and the language of their
 * emails, saved on every booking of theirs (`api.updateClient`). A changed
 * email moves their bookings and the team's notes to it; the page then opens
 * the client under it (`onSaved`).
 */
export function EditClient({ client, onSaved, onClose }: { client: ClientSummary; onSaved: (email: string) => void; onClose: () => void }) {
  const { token, content } = useDashboard();
  const t = content.clients.detail.edit;
  const toast = useToast();
  const ids = { name: useId(), email: useId(), phone: useId() };
  const [name, setName] = useState(client.name);
  const [email, setEmail] = useState(client.email);
  const [phone, setPhone] = useState(() => (client.phone ? phoneDraft(client.phone) : emptyPhone()));
  const [locale, setLocale] = useState<ClientLocale>(LOCALES.find((item) => item === client.locale) ?? "en");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(false);

  const phoneValue = completePhone(phone);
  const nameOk = name.trim().length > 0;
  const emailOk = looksLikeEmail(email);
  const valid = nameOk && emailOk && phoneValue !== null;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (!valid) return;
    setBusy(true);
    setProblem(false);
    const newEmail = email.trim().toLowerCase();
    try {
      const result = await api.updateClient(
        { email: client.email, name: name.trim(), phone: phoneValue ?? "", locale, ...(newEmail !== client.email ? { newEmail } : {}) },
        token,
      );
      toast({ text: t.saved });
      onSaved(result.email);
    } catch {
      setProblem(true);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="mt-4 space-y-4 rounded-2xl border border-border bg-subtle/50 p-4">
      <p className="font-semibold text-fg">{t.title}</p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={ids.name} className={labelClass}>
            {t.name}
          </label>
          <input id={ids.name} value={name} onChange={(event) => setName(event.target.value)} maxLength={80} aria-invalid={(tried && !nameOk) || undefined} className={fieldClass} />
          {tried && !nameOk ? <p className={errorClass}>{t.invalidName}</p> : null}
        </div>
        <div>
          <label htmlFor={ids.phone} className={labelClass}>
            {t.phone}
          </label>
          <PhoneField id={ids.phone} value={phone} onChange={setPhone} labels={content.phone} locale="en" showErrors={tried} />
          {tried && phoneValue === null ? <p className={errorClass}>{t.invalidPhone}</p> : null}
        </div>
        <div className="sm:col-span-2">
          <label htmlFor={ids.email} className={labelClass}>
            {t.email}
          </label>
          <input
            id={ids.email}
            type="email"
            inputMode="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            maxLength={254}
            autoComplete="off"
            aria-invalid={(tried && !emailOk) || undefined}
            className={fieldClass}
          />
          {tried && !emailOk ? <p className={errorClass}>{t.invalidEmail}</p> : <p className={hintClass}>{t.emailHint}</p>}
        </div>
      </div>
      <div>
        <p className={labelClass}>{t.language}</p>
        <ChoiceChips
          className="mt-1.5"
          label={t.language}
          value={locale}
          choices={LOCALES.map((value) => ({ value, label: content.booking.languages[value] }))}
          onChange={setLocale}
        />
      </div>
      <p className="text-xs text-muted">{client.bookings > 0 ? fillTemplate(t.applies, { count: client.bookings }) : t.appliesNone}</p>
      {problem ? <Notice text={content.booking.errors.generic} error /> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
          {busy ? content.booking.actions.working : t.save}
        </Button>
        <Button variant="ghost" disabled={busy} onClick={onClose}>
          {t.cancel}
        </Button>
      </div>
    </form>
  );
}
