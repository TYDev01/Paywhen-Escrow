/**
 * Branded transactional email layout (black / white / yellow, "Pay When You See").
 * Table-based with inline styles so it renders in Gmail, Outlook and Apple Mail.
 * Every piece of text is HTML-escaped here: callers pass plain strings.
 */

export interface EmailContent {
  /** Hidden inbox preview line. */
  preheader: string;
  heading: string;
  /** Plain-text paragraphs. */
  paragraphs: string[];
  button?: { label: string; url: string };
  /** Numbered steps, shown after the button. */
  steps?: { title: string; body: string }[];
  /** Key/value rows, e.g. an escrow summary. */
  details?: { label: string; value: string }[];
  /** Small print under a divider. */
  footnote?: string;
}

const BRAND = "Pay When You See";
const YELLOW = "#FFD60A";

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export function renderEmailHtml(c: EmailContent): string {
  const p = (text: string) =>
    `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#1d1d1f;">${escapeHtml(text)}</p>`;

  const button = c.button
    ? `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:8px 0 24px;">
        <tr><td style="border-radius:999px;background:${YELLOW};">
          <a href="${escapeHtml(c.button.url)}" target="_blank"
             style="display:inline-block;padding:14px 28px;font-family:${FONT};font-size:16px;font-weight:700;color:#000000;text-decoration:none;border-radius:999px;">
            ${escapeHtml(c.button.label)}
          </a>
        </td></tr>
      </table>
      <p style="margin:0 0 24px;font-size:13px;line-height:1.5;color:#6e6e73;">
        Button not working? Copy this link into your browser:<br/>
        <a href="${escapeHtml(c.button.url)}" style="color:#1d1d1f;word-break:break-all;">${escapeHtml(c.button.url)}</a>
      </p>`
    : "";

  const details = c.details?.length
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"
         style="margin:0 0 24px;border:1px solid #e5e5ea;border-radius:12px;">
        ${c.details
          .map(
            (d, i) => `<tr>
              <td style="padding:12px 16px;font-size:14px;color:#6e6e73;${i ? "border-top:1px solid #e5e5ea;" : ""}">${escapeHtml(d.label)}</td>
              <td style="padding:12px 16px;font-size:14px;font-weight:600;color:#1d1d1f;text-align:right;${i ? "border-top:1px solid #e5e5ea;" : ""}">${escapeHtml(d.value)}</td>
            </tr>`,
          )
          .join("")}
      </table>`
    : "";

  const steps = c.steps?.length
    ? `<p style="margin:8px 0 12px;font-size:14px;font-weight:700;letter-spacing:.02em;text-transform:uppercase;color:#6e6e73;">How it works</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 8px;">
        ${c.steps
          .map(
            (s, i) => `<tr>
              <td valign="top" style="padding:0 14px 16px 0;width:32px;">
                <div style="width:28px;height:28px;line-height:28px;border-radius:999px;background:#000000;color:${YELLOW};font-size:14px;font-weight:700;text-align:center;">${i + 1}</div>
              </td>
              <td valign="top" style="padding:0 0 16px;">
                <div style="font-size:15px;font-weight:700;color:#1d1d1f;">${escapeHtml(s.title)}</div>
                <div style="font-size:14px;line-height:1.5;color:#424245;margin-top:2px;">${escapeHtml(s.body)}</div>
              </td>
            </tr>`,
          )
          .join("")}
      </table>`
    : "";

  const footnote = c.footnote
    ? `<hr style="border:0;border-top:1px solid #e5e5ea;margin:8px 0 16px;"/>
       <p style="margin:0;font-size:13px;line-height:1.5;color:#6e6e73;">${escapeHtml(c.footnote)}</p>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<meta name="color-scheme" content="light"/><title>${escapeHtml(c.heading)}</title></head>
<body style="margin:0;padding:0;background:#f5f5f7;font-family:${FONT};">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(c.preheader)}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f5f5f7;">
    <tr><td align="center" style="padding:32px 16px;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;">
        <tr><td style="background:#000000;border-radius:20px 20px 0 0;padding:22px 32px;">
          <span style="font-family:${FONT};font-size:18px;font-weight:800;letter-spacing:-.01em;color:#ffffff;">${BRAND}</span>
          <span style="display:inline-block;width:8px;height:8px;border-radius:999px;background:${YELLOW};margin-left:4px;"></span>
        </td></tr>
        <tr><td style="background:#ffffff;border-radius:0 0 20px 20px;padding:32px;font-family:${FONT};">
          <h1 style="margin:0 0 16px;font-size:26px;line-height:1.25;font-weight:800;letter-spacing:-.02em;color:#000000;">${escapeHtml(c.heading)}</h1>
          ${c.paragraphs.map(p).join("")}
          ${details}
          ${button}
          ${steps}
          ${footnote}
        </td></tr>
        <tr><td style="padding:20px 32px;text-align:center;font-family:${FONT};font-size:12px;line-height:1.5;color:#86868b;">
          ${BRAND} · Secure escrow payments. Money is released only when the buyer is satisfied.
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

/** Plain-text twin of the HTML, for clients that don't render HTML. */
export function renderEmailText(c: EmailContent): string {
  const parts: string[] = [c.heading, "", ...c.paragraphs.flatMap((x) => [x, ""])];
  if (c.details?.length) parts.push(...c.details.map((d) => `${d.label}: ${d.value}`), "");
  if (c.button) parts.push(`${c.button.label}: ${c.button.url}`, "");
  if (c.steps?.length) {
    parts.push("How it works:");
    c.steps.forEach((s, i) => parts.push(`${i + 1}. ${s.title}: ${s.body}`));
    parts.push("");
  }
  if (c.footnote) parts.push(c.footnote, "");
  parts.push(`${BRAND}: secure escrow payments.`);
  return parts.join("\n");
}

export function renderEmail(c: EmailContent): { html: string; text: string } {
  return { html: renderEmailHtml(c), text: renderEmailText(c) };
}
