"use client";

import { NativeSelect } from "@/components/common/form/NativeSelect";
import { fieldClass, labelClass } from "@/components/common/form/styles";
import { cleanHandle, profileUrl, SOCIAL_NAMES, SOCIAL_NETWORKS, type SocialNetwork } from "@/lib/reviews/social";
import { cn } from "@/lib/utils/cn";
import type { DashboardReview } from "@/types";
import type { DashboardContent } from "../dashboard.schema";

type Labels = DashboardContent["reviews"]["social"];

/** A social account being typed: the network, what was typed, and whether it shows with the review. */
export type SocialDraft = { network: SocialNetwork; handle: string; shown: boolean };

export const socialDraftOf = (social: DashboardReview["social"]): SocialDraft =>
  social ? { network: social.network, handle: social.handle, shown: social.shown } : { network: "instagram", handle: "", shown: false };

/** The account to save: null when nothing was typed, `"invalid"` when it isn't a username. */
export const socialToSave = (draft: SocialDraft): DashboardReview["social"] | "invalid" => {
  if (!draft.handle.trim()) return null;
  const handle = cleanHandle(draft.network, draft.handle);
  return handle ? { network: draft.network, handle, shown: draft.shown } : "invalid";
};

/** The account's fields in the edit and add forms. */
export function SocialFields({ value, onChange, labels: s }: { value: SocialDraft; onChange: (value: SocialDraft) => void; labels: Labels }) {
  const invalid = socialToSave(value) === "invalid";
  return (
    <fieldset className="rounded-2xl border border-border p-4">
      <legend className="px-1 text-sm font-medium text-fg">{s.title}</legend>
      <div className="grid gap-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
        <div>
          <p className={labelClass}>{s.network}</p>
          <NativeSelect
            className="mt-1.5"
            label={s.network}
            value={value.network}
            options={SOCIAL_NETWORKS.map((network) => ({ value: network, label: SOCIAL_NAMES[network] }))}
            onChange={(network) => onChange({ ...value, network: network as SocialNetwork })}
          />
        </div>
        <label className="block">
          <span className={labelClass}>{s.handle}</span>
          <input
            value={value.handle}
            maxLength={200}
            autoCapitalize="none"
            spellCheck={false}
            placeholder="@asha.patil"
            aria-invalid={invalid || undefined}
            onChange={(event) => onChange({ ...value, handle: event.target.value })}
            className={fieldClass}
          />
          <span className={cn("mt-1.5 block text-xs", invalid ? "text-rose-700 dark:text-rose-300" : "text-muted")}>{invalid ? s.invalid : s.handleHint}</span>
        </label>
      </div>
      {value.handle.trim() && !invalid ? (
        <label className="mt-3 flex cursor-pointer items-start gap-3">
          <input type="checkbox" checked={value.shown} onChange={(event) => onChange({ ...value, shown: event.target.checked })} className="mt-1 size-4 shrink-0 accent-primary" />
          <span className="text-sm text-fg">
            {s.shown}
            <span className="block text-xs text-muted">{s.shownHint}</span>
          </span>
        </label>
      ) : null}
    </fieldset>
  );
}

/** On a review card: the account (a link to it) and whether the website shows it. */
export function SocialLine({ social, labels: s }: { social: NonNullable<DashboardReview["social"]>; labels: Labels }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <a href={profileUrl(social.network, social.handle)} target="_blank" rel="noopener noreferrer" className="text-accent-ink hover:underline">
        {SOCIAL_NAMES[social.network]} · @{social.handle}
      </a>
      <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", social.shown ? "bg-emerald-600/10 text-emerald-800 dark:text-emerald-300" : "bg-subtle text-muted")}>
        {social.shown ? s.onSite : s.private}
      </span>
    </span>
  );
}
