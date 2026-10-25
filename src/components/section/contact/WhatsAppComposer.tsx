"use client";

import { Mail, Send } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { buttonClasses } from "@/components/common/Button";
import { whatsappHref } from "@/lib/booking";
import { fillTemplate } from "@/lib/format";
import { cn } from "@/lib/utils/cn";
import type { ContactContent } from "@/types";

type WhatsAppComposerProps = {
  form: ContactContent["form"];
  email: string;
};

const field =
  "mt-1.5 w-full rounded-2xl border border-border bg-bg px-4 py-3 text-fg placeholder:text-muted/70 [&:not(textarea)]:h-12 " +
  "transition-colors focus:border-accent-ink focus:outline-none focus:ring-2 focus:ring-accent/40";

/**
 * A short form that writes the visitor's message into WhatsApp (or an email).
 * Nothing is sent to or stored by the website — the visitor's own app sends it.
 */
export function WhatsAppComposer({ form, email }: WhatsAppComposerProps) {
  const [name, setName] = useState("");
  const [topic, setTopic] = useState(form.topics[0] ?? "");
  const [message, setMessage] = useState("");
  const ids = { name: useId(), topic: useId(), message: useId() };

  const text = fillTemplate(form.template, { name: name.trim(), topic, message: message.trim() });

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    window.open(whatsappHref(text), "_blank", "noopener,noreferrer");
  };

  return (
    <form onSubmit={onSubmit} className="rounded-[2rem] border border-border bg-surface p-6 md:p-8">
      <h3 className="font-display text-2xl font-semibold text-fg">{form.title}</h3>
      <p className="mt-2 text-muted">{form.text}</p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={ids.name} className="text-sm font-medium text-fg">
            {form.nameLabel}
          </label>
          <input
            id={ids.name}
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="name"
            required
            className={field}
          />
        </div>
        <div>
          <label htmlFor={ids.topic} className="text-sm font-medium text-fg">
            {form.topicLabel}
          </label>
          <select id={ids.topic} value={topic} onChange={(event) => setTopic(event.target.value)} className={field}>
            {form.topics.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </select>
        </div>
      </div>
      <div className="mt-4">
        <label htmlFor={ids.message} className="text-sm font-medium text-fg">
          {form.messageLabel}
        </label>
        <textarea
          id={ids.message}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder={form.messagePlaceholder}
          rows={5}
          required
          className={cn(field, "resize-y")}
        />
      </div>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <button type="submit" className={cn(buttonClasses({ size: "lg" }), "bg-brand-whatsapp text-white")}>
          <Send className="size-4" aria-hidden />
          {form.submitLabel}
        </button>
        <a
          href={`mailto:${email}?subject=${encodeURIComponent(topic)}&body=${encodeURIComponent(text)}`}
          className={buttonClasses({ variant: "secondary", size: "lg" })}
        >
          <Mail className="size-4" aria-hidden />
          {form.emailLabel}
        </a>
      </div>
      <p className="mt-4 text-xs text-muted">{form.note}</p>
    </form>
  );
}
