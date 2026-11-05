/**
 * Files Siddhesh sends with a client's session notes. They are never stored:
 * they go from the dashboard to the backend and out as email attachments, and
 * only their names and sizes are kept (docs/dashboard/SKILL.md). The same
 * rules run in the dashboard (before sending) and the backend (on arrival).
 */

/** What can be attached: PDFs, pictures, text (every email service takes these). */
export const NOTE_FILE_TYPES = ["application/pdf", "image/jpeg", "image/png", "text/plain"] as const;

/**
 * All attachments of one email together. Emails grow by about a third on the
 * way (attachments travel as text), and Gmail refuses anything over 25 MB.
 */
export const NOTE_FILES_MAX_BYTES = 15 * 1024 * 1024;

/** Files in one email. */
export const NOTE_FILES_MAX_COUNT = 10;

/**
 * A campaign's files: fewer and smaller, since every email to every
 * subscriber carries them (and they're held until it has gone out).
 */
export const CAMPAIGN_FILES_MAX_BYTES = 10 * 1024 * 1024;
export const CAMPAIGN_FILES_MAX_COUNT = 5;

export type AttachmentLimits = { maxBytes: number; maxCount: number };
const NOTE_LIMITS: AttachmentLimits = { maxBytes: NOTE_FILES_MAX_BYTES, maxCount: NOTE_FILES_MAX_COUNT };

export type AttachmentProblem = { kind: "type"; name: string } | { kind: "count" } | { kind: "size" };

/** Why these files can't go in one email, or null when they can. */
export const attachmentProblem = (files: readonly { name: string; type: string; size: number }[], limits: AttachmentLimits = NOTE_LIMITS): AttachmentProblem | null => {
  const wrong = files.find((file) => !(NOTE_FILE_TYPES as readonly string[]).includes(file.type));
  if (wrong) return { kind: "type", name: wrong.name };
  if (files.length > limits.maxCount) return { kind: "count" };
  if (files.reduce((total, file) => total + file.size, 0) > limits.maxBytes) return { kind: "size" };
  return null;
};

/** A name Storage accepts for a file (letters, numbers, dots, hyphens, underscores), keeping its extension. */
export const storageName = (name: string): string => {
  const clean = attachmentName(name);
  const dot = clean.lastIndexOf(".");
  const base = (dot > 0 ? clean.slice(0, dot) : clean).normalize("NFKD").replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "file";
  const extension = dot > 0 ? clean.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8) : "";
  return extension ? `${base}.${extension}` : base;
};

/** A file's name as the client sees it: no folders or control characters, at most 120 characters (keeping the extension). */
export const attachmentName = (name: string): string => {
  const clean = (name.split(/[\\/]/).at(-1) ?? "").replace(/[\u0000-\u001f\u007f"]/g, "").trim();
  if (!clean) return "file";
  if (clean.length <= 120) return clean;
  const dot = clean.lastIndexOf(".");
  const extension = dot > 0 && clean.length - dot <= 9 ? clean.slice(dot) : "";
  return clean.slice(0, 120 - extension.length) + extension;
};

/** "320 KB", "2.4 MB", "15 MB". */
export const sizeLabel = (bytes: number): string =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1).replace(/\.0$/, "")} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
