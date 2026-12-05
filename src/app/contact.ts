/**
 * How a parent can reach whoever runs this copy of the game: an email
 * address or a web page, written here by the owner. Empty (the default):
 * the "For grown-ups" card, the Grown-ups corner and the privacy page
 * (public/privacy.html, filled in at build time by vite.config.ts) show no
 * contact line at all.
 *
 * One place only: nothing else in the game names a contact.
 */
export const GROWN_UPS_CONTACT = "";

/** The contact to show, trimmed, or null when none is set. */
export function contactLine(value: string = GROWN_UPS_CONTACT): string | null {
  const v = value.trim();
  return v ? v : null;
}

/** Where the privacy page takes its contact line, one marker per language. */
export const CONTACT_MARKS = { en: "<!--grown-ups-contact:en-->", ar: "<!--grown-ups-contact:ar-->" } as const;

const escapeHtml = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);

/**
 * The privacy page with its contact line filled in (vite.config.ts runs it
 * on the built page): a line in each language when a contact is set, and
 * nothing at all (the markers stay as invisible comments) when it is not.
 */
export function fillContact(html: string, lead: { en: string; ar: string }, value: string = GROWN_UPS_CONTACT): string {
  const c = contactLine(value);
  if (!c) return html;
  const line = (words: string): string => `<p>${escapeHtml(words)} <bdi dir="ltr">${escapeHtml(c)}</bdi></p>`;
  return html.split(CONTACT_MARKS.en).join(line(lead.en)).split(CONTACT_MARKS.ar).join(line(lead.ar));
}
