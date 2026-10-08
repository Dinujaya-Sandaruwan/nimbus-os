// Link addresses as typed in Office's Insert Hyperlink, shared by Writer and Sheets.

const SCHEME = /^[a-z][a-z\d+.-]*:/i;
const EMAIL = /^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/;
const DOMAIN = /^(www\.|[\w-]+(\.[\w-]+)*\.[a-z]{2,}([/:?#]|$))/i;

/**
 * What Office makes of a typed address: an e-mail address gains `mailto:`,
 * a web address without a scheme `http://`; paths stay as they are.
 */
export function normalizeAddress(text: string): string {
  const address = text.trim();
  if (!address || address.startsWith('/') || SCHEME.test(address)) return address;
  if (EMAIL.test(address)) return `mailto:${address}`;
  if (DOMAIN.test(address)) return `http://${address}`;
  return address;
}

/** An e-mail link's address, with the subject Office puts after it. */
export function mailto(address: string, subject: string): string {
  const to = address.trim().replace(/^mailto:/i, '');
  return `mailto:${to}${subject.trim() ? `?subject=${encodeURIComponent(subject.trim())}` : ''}`;
}

/** The address and subject of a `mailto:` link. */
export function parseMailto(href: string): { address: string; subject: string } {
  const [address = '', query = ''] = href.replace(/^mailto:/i, '').split('?');
  const subject = new URLSearchParams(query).get('subject') ?? '';
  return { address: decodeURIComponent(address), subject };
}
