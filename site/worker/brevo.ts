// Sends one email through Brevo. Settings are in the Worker (Settings > Variables and secrets); see the README.

export interface BrevoEnv {
  /** Brevo API key (SMTP & API > API keys). A secret. */
  BREVO_API_KEY?: string;
  /** The sender: an address Brevo has verified, ideally on the company's own domain. */
  QUOTE_FROM?: string;
  QUOTE_FROM_NAME?: string;
  /** "true": log the emails instead of sending them. For local testing only. */
  QUOTE_DRY_RUN?: string;
}

export interface Email {
  to: string[];
  subject: string;
  html: string;
  text: string;
  replyTo?: { email: string; name?: string };
  /** The sender's name, when it is not the usual one. */
  fromName?: string;
  tag: string;
  /** `content` is base64. */
  attachment?: { name: string; content: string };
}

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';

/** True once Brevo has accepted the email. Never throws: a failure is logged. */
export async function sendEmail(env: BrevoEnv, email: Email): Promise<boolean> {
  if (env.QUOTE_DRY_RUN === 'true') {
    console.log(`${email.tag} (dry run, not sent):\n` + JSON.stringify({ ...email, attachment: email.attachment && { ...email.attachment, content: `(${email.attachment.content.length} characters)` } }, null, 2));
    return true;
  }
  if (!env.BREVO_API_KEY || !env.QUOTE_FROM || !email.to.length) {
    console.error(`${email.tag}: BREVO_API_KEY, QUOTE_FROM and QUOTE_TO must all be set`);
    return false;
  }
  try {
    const res = await fetch(BREVO_URL, {
      method: 'POST',
      headers: { 'api-key': env.BREVO_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        sender: { email: env.QUOTE_FROM, name: email.fromName || env.QUOTE_FROM_NAME || 'Site Pro Billard' },
        to: email.to.map((address) => ({ email: address })),
        ...(email.replyTo && { replyTo: email.replyTo }),
        subject: email.subject,
        htmlContent: email.html,
        textContent: email.text,
        tags: [email.tag],
        ...(email.attachment && { attachment: [email.attachment] }),
      }),
      signal: AbortSignal.timeout(email.attachment ? 25_000 : 10_000),
    });
    if (res.ok) return true;
    console.error(`${email.tag}: Brevo answered ${res.status}: ${(await res.text()).slice(0, 500)}`);
  } catch (e) {
    console.error(`${email.tag}: could not reach Brevo`, e);
  }
  return false;
}
