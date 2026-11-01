/**
 * A Google Meet link as it's pasted ("meet.google.com/abc-defg-hij", with or
 * without https:// or anything after the code), in its plain form; null when
 * it isn't one. Pasted links are only ever Meet links, so the website, the
 * emails and WhatsApp can all say "Join Google Meet".
 */
export const meetLink = (input: string): string | null => {
  const match = /^(?:https?:\/\/)?meet\.google\.com\/([a-z]{3}-[a-z]{4}-[a-z]{3})(?:[/?#]\S*)?$/i.exec(input.trim());
  return match?.[1] ? `https://meet.google.com/${match[1].toLowerCase()}` : null;
};
