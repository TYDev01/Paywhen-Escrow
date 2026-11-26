import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/**
 * Minimal mail service. The default transport ("log") writes the message to the
 * server log — honest for development: no real email is sent, and nothing is
 * silently dropped. An SMTP adapter would be added here for production.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly config: ConfigService) {}

  async send(message: MailMessage): Promise<void> {
    const transport = this.config.get<string>("MAIL_TRANSPORT", "log");
    const from = this.config.get<string>("MAIL_FROM", "Escrow <no-reply@example.com>");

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
  }
}
