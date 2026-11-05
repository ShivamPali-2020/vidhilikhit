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

export type AttachmentProblem = { kind: "type"; name: string } | { kind: "count" } | { kind: "size" };

/** Why these files can't go in one email, or null when they can. */
export const attachmentProblem = (files: readonly { name: string; type: string; size: number }[]): AttachmentProblem | null => {
  const wrong = files.find((file) => !(NOTE_FILE_TYPES as readonly string[]).includes(file.type));
  if (wrong) return { kind: "type", name: wrong.name };
  if (files.length > NOTE_FILES_MAX_COUNT) return { kind: "count" };
  if (files.reduce((total, file) => total + file.size, 0) > NOTE_FILES_MAX_BYTES) return { kind: "size" };
  return null;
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
