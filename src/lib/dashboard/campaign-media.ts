import { storageName } from "@/lib/notes/attachments";
import { getSupabase } from "@/lib/supabase/client";
import type { CampaignFile } from "@/types";

/**
 * Pictures and files for campaign emails (docs/dashboard/SKILL.md →
 * Campaigns), owners only under Storage's row-level security:
 * - pictures (`campaign-images`, public): shrunk here first (at most 1200
 *   pixels wide, JPEG, usually 100–250 KB), kept, since emails show them by
 *   their link each time they're opened;
 * - attached files (`campaign-files`, private): kept only until the campaign
 *   has gone out, then the backend deletes them (their names stay).
 */

const IMAGES = "campaign-images";
const FILES = "campaign-files";
/** Widest a picture is kept (twice the email's column, sharp on phones). */
const MAX_WIDTH = 1200;
/** Largest a shrunk picture may be (the bucket refuses over 1 MB). */
const MAX_PICTURE_BYTES = 600 * 1024;

/** Why a picture couldn't be used. */
export class PictureProblem extends Error {
  constructor(readonly kind: "unreadable" | "tooBig") {
    super(kind);
    this.name = "PictureProblem";
  }
}

const toBlob = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));

/** A picture made email-sized: at most 1200 wide, JPEG on white (for see-through PNGs), smaller quality until it fits. */
export const shrinkPicture = async (file: File): Promise<Blob> => {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new PictureProblem("unreadable");
  }
  const scale = Math.min(1, MAX_WIDTH / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new PictureProblem("unreadable");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.82, 0.72, 0.6, 0.5]) {
    const blob = await toBlob(canvas, quality);
    if (blob && blob.size <= MAX_PICTURE_BYTES) return blob;
  }
  throw new PictureProblem("tooBig");
};

/** A short description from a file's name ("diwali-offer.png" → "diwali offer"). */
const describe = (name: string) =>
  name
    .replace(/\.[^.]+$/, "")
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);

/** Shrinks and uploads a picture for a campaign; returns its public link and a description. */
export const uploadCampaignPicture = async (campaignId: string, file: File): Promise<{ src: string; alt: string }> => {
  const blob = await shrinkPicture(file);
  const supabase = await getSupabase();
  const path = `${campaignId}/${crypto.randomUUID().slice(0, 8)}-${storageName(file.name).replace(/\.[^.]+$/, "")}.jpg`;
  const { error } = await supabase.storage.from(IMAGES).upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
  if (error) throw error;
  return { src: supabase.storage.from(IMAGES).getPublicUrl(path).data.publicUrl, alt: describe(file.name) };
};

/** Uploads files to attach to a campaign (a file with the same stored name is replaced); returns them as listed. */
export const uploadCampaignFiles = async (campaignId: string, files: File[]): Promise<CampaignFile[]> => {
  const supabase = await getSupabase();
  const added: CampaignFile[] = [];
  for (const file of files) {
    const path = storageName(file.name);
    const { error } = await supabase.storage.from(FILES).upload(`${campaignId}/${path}`, file, { upsert: true, contentType: file.type || undefined });
    if (error) throw error;
    added.push({ name: file.name, path, size: file.size, type: file.type });
  }
  return added;
};

/** Deletes an attached file. */
export const removeCampaignFile = async (campaignId: string, file: CampaignFile): Promise<void> => {
  const supabase = await getSupabase();
  const { error } = await supabase.storage.from(FILES).remove([`${campaignId}/${file.path}`]);
  if (error) throw error;
};

/** Deletes everything a deleted draft had in Storage (its pictures and files). */
export const removeCampaignStorage = async (campaignId: string): Promise<void> => {
  const supabase = await getSupabase();
  for (const bucket of [IMAGES, FILES]) {
    const { data } = await supabase.storage.from(bucket).list(campaignId, { limit: 1000 });
    const paths = (data ?? []).filter((item) => item.id).map((item) => `${campaignId}/${item.name}`);
    if (paths.length > 0) await supabase.storage.from(bucket).remove(paths);
  }
};
