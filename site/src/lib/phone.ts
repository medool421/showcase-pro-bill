// Phone numbers: links and comparison. Shared by the site and the Cloudflare Worker, so no imports.

/** People sometimes type two numbers ("06… / 05…"): the first complete one is used. */
function first(phone: string): string {
  return phone.split(/[/,;]|\bou\b|\bet\b/i).find((p) => p.replace(/\D/g, '').length >= 9) ?? phone;
}

const isMoroccan = (n: string) => /^212[5-8]\d{8}$/.test(n);

/** One form for every way of typing a number: 06 12 34 56 78, +212 6 12…, 00212 (0)6 12… all give 212612345678. */
export function normalizePhone(phone: string): string {
  const p = first(phone);
  let d = p.replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  else if (/^0[5-8]\d{8}$/.test(d)) d = '212' + d.slice(1);
  else if (!p.includes('+') && /^[5-8]\d{8}$/.test(d)) d = '212' + d;
  return /^2120\d{9}$/.test(d) ? '212' + d.slice(4) : d;
}

/** Phone number to a tel: href. */
export function telHref(phone: string): string {
  const n = normalizePhone(phone);
  return 'tel:' + (isMoroccan(n) ? '+' + n : first(phone).replace(/[^+\d]/g, ''));
}

/** Moroccan number to a WhatsApp link (06… becomes 2126…). */
export function whatsappHref(phone: string, text = ''): string {
  return 'https://wa.me/' + normalizePhone(phone) + (text ? '?text=' + encodeURIComponent(text) : '');
}

/** Whether a number can be expected on WhatsApp: a Moroccan mobile, or a foreign number typed with its country code. */
export function hasWhatsapp(phone: string): boolean {
  const n = normalizePhone(phone);
  if (n.startsWith('212')) return /^212[67]\d{8}$/.test(n);
  return /^\s*(\+|00)/.test(first(phone)) && /^[1-9]\d{8,14}$/.test(n);
}
