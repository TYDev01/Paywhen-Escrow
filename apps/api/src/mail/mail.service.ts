import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

interface Sender {
  name?: string;
  email: string;
}

const BREVO_ENDPOINT = "https://api.brevo.com/v3/smtp/email";

/**
 * Mail service with pluggable transports.
 *
 *  - "log"   (default): writes the message to the server log — honest for
 *            development: no real email is sent, and nothing is silently dropped.
 *  - "brevo": sends through the Brevo (https://www.brevo.com) transactional
 *            email REST API using BREVO_API_KEY.
 *  - "smtp":  reserved; no SMTP adapter is wired in this build, so it falls back
 *            to logging rather than silently dropping the message.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly config: ConfigService) {}

  /** Send a message. Never throws: resolves to false when it could not be handed over. */
  async send(message: MailMessage): Promise<boolean> {
    const transport = this.config.get<string>("MAIL_TRANSPORT", "log");
    const from = this.config.get<string>("MAIL_FROM", "Escrow <no-reply@example.com>");

    if (transport === "brevo") {
      return this.sendViaBrevo(message, from);
    }

    if (transport === "smtp") {
      // No SMTP adapter is wired in this build; fall back to logging so the
      // message is never silently lost.
      this.logger.warn("MAIL_TRANSPORT=smtp but no SMTP adapter is configured; logging the email instead.");
    }

    this.logger.log(
      `\n──────── EMAIL (${transport}) ────────\n` +
        `From: ${from}\nTo: ${message.to}\nSubject: ${message.subject}\n\n${message.text}\n` +
        `──────────────────────────────────────`,
    );
    return true;
  }

  private async sendViaBrevo(message: MailMessage, from: string): Promise<boolean> {
    const apiKey = this.config.get<string>("BREVO_API_KEY");
    if (!apiKey) {
      // Env validation requires the key when the transport is brevo, so this is
      // a defensive guard. Log the message rather than drop it silently.
      this.logger.error("MAIL_TRANSPORT=brevo but BREVO_API_KEY is missing; logging the email instead.");
      this.logger.log(`To: ${message.to}\nSubject: ${message.subject}\n\n${message.text}`);
      return false;
    }

    const sender = this.parseSender(from);
    const html = message.html ?? this.textToHtml(message.text);

    try {
      const response = await fetch(BREVO_ENDPOINT, {
        method: "POST",
        // Callers wait for this, so a stalled provider must not hang their request.
        signal: AbortSignal.timeout(10_000),
        headers: {
          "api-key": apiKey,
          "content-type": "application/json",
          accept: "application/json",
        },
        body: JSON.stringify({
          sender,
          to: [{ email: message.to }],
          subject: message.subject,
          textContent: message.text,
          htmlContent: html,
        }),
      });

      if (!response.ok) {
        const detail = await response.text().catch(() => "<no body>");
        this.logger.error(
          `Brevo rejected the email to ${message.to} (HTTP ${response.status}): ${detail}`,
        );
        return false;
      }

      const body = (await response.json().catch(() => ({}))) as { messageId?: string };
      this.logger.log(
        `Email sent via Brevo to ${message.to} (subject: "${message.subject}"${body.messageId ? `, messageId: ${body.messageId}` : ""}).`,
      );
      return true;
    } catch (error) {
      this.logger.error(
        `Failed to send email via Brevo to ${message.to}: ${error instanceof Error ? error.message : String(error)}`,
      );
      return false;
    }
  }

  /** Parse a "Name <email>" or bare "email" string into a Brevo sender object. */
  private parseSender(from: string): Sender {
    const match = /^\s*(.*?)\s*<\s*([^>]+?)\s*>\s*$/.exec(from);
    if (match && match[2]) {
      const name = match[1];
      const email = match[2];
      return name ? { name, email } : { email };
    }
    return { email: from.trim() };
  }

  /** Minimal, safe HTML fallback when a caller supplies only plain text. */
  private textToHtml(text: string): string {
    const escaped = text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
    return `<p>${escaped.replace(/\n{2,}/g, "</p><p>").replace(/\n/g, "<br/>")}</p>`;
  }
}
