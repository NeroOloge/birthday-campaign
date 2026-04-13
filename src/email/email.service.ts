import 'dotenv/config';
import { Injectable, Logger } from '@nestjs/common';
import { EmailParams, MailerSend, Recipient, Sender } from 'mailersend';
import { ConfigService } from '@nestjs/config';
import { EmailTemplateCompiler } from './email-template-compiler';
import { BirthdayEmailPayload, EmailSendResult } from './email.interface';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  private readonly mailerSend: MailerSend;

  constructor(
    private readonly config: ConfigService,
    private readonly templateCompiler: EmailTemplateCompiler,
  ) {
    this.mailerSend = new MailerSend({
      apiKey: this.config.getOrThrow<string>('MAILERSEND_API_TOKEN'),
    });
  }

  async sendBirthdayEmail(
    payload: BirthdayEmailPayload,
  ): Promise<EmailSendResult> {
    try {
      const sentFrom = new Sender(
        `${this.config.get('EMAIL_FROM')}`,
        'R-ainbow Marketplace',
      );

      const recipients = [new Recipient(payload.customer.email, 'Your Client')];

      const html = this.templateCompiler.render('birthday', {
        firstName: payload.customer.firstName,
        discountCode: payload.discountCode,
        discountPercentage: payload.discountPercentage,
        validUntil: payload.validUntil,
        products: payload.recommendedProducts,
        currency: '£',
        appUrl: this.config.get<string>('APP_URL'),
        unsubscribeUrl: `${this.config.get('APP_URL')}/unsubscribe/${payload.customer.id}`,
      });

      const emailParams = new EmailParams()
        .setFrom(sentFrom)
        .setTo(recipients)
        .setReplyTo(sentFrom)
        .setSubject(
          `🎉 Happy Birthday ${payload.customer.firstName} — your gift inside`,
        )
        .setHtml(html);

      const result = await this.mailerSend.email.send(emailParams);

      this.logger.log(
        `Birthday email sent to ${payload.customer.email} — statusCode: ${result.statusCode}`,
      );

      return { success: true, statusCode: `${result.statusCode}` };
    } catch (error) {
      this.logger.error(
        `Failed to send birthday email to ${payload.customer.email}`,
        error.stack,
      );
      return { success: false, error: error.message };
    }
  }

  // Useful for local dev — logs email to console instead of sending
  sendBirthdayEmailDry(payload: BirthdayEmailPayload): EmailSendResult {
    const html = this.templateCompiler.render('birthday', {
      firstName: payload.customer.firstName,
      discountCode: payload.discountCode,
      discountPercentage: payload.discountPercentage,
      validUntil: payload.validUntil,
      products: payload.recommendedProducts,
      currency: '£',
      appUrl: 'http://localhost:3000',
      unsubscribeUrl: `http://localhost:3000/unsubscribe/${payload.customer.id}`,
    });

    this.logger.debug(
      `[DRY RUN] Would send email to: ${payload.customer.email}`,
    );
    this.logger.debug(
      `[DRY RUN] Subject: Happy Birthday ${payload.customer.firstName}`,
    );
    this.logger.debug(`[DRY RUN] Discount Code: ${payload.discountCode}`);
    this.logger.debug(`[DRY RUN] HTML length: ${html.length} chars`);

    return { success: true, statusCode: 'dry-run-no-message-id' };
  }
}
