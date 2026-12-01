import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

export interface MailPayload {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export type CustomMailSender = (payload: MailPayload) => Promise<void>;

let testMailSender: CustomMailSender | null = null;

export function setMailSenderForTesting(sender: CustomMailSender | null): void {
  testMailSender = sender;
}

export const emailService = {
  isConfigured(): boolean {
    if (testMailSender) return true;
    return Boolean(env.smtp.host && env.smtp.from);
  },

  async sendMail(payload: MailPayload): Promise<void> {
    if (testMailSender) {
      await testMailSender(payload);
      return;
    }

    if (!env.smtp.host || !env.smtp.from) {
      throw new Error(
        'Email delivery is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and EMAIL_FROM.'
      );
    }

    const transporter = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.secure,
      auth:
        env.smtp.user && env.smtp.pass
          ? {
              user: env.smtp.user,
              pass: env.smtp.pass,
            }
          : undefined,
    });

    await transporter.sendMail({
      from: env.smtp.from,
      to: payload.to,
      subject: payload.subject,
      text: payload.text,
      html: payload.html,
    });
  },
};
