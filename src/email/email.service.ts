import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private transporter: nodemailer.Transporter;
  private readonly fromEmail: string;
  private readonly appUrl: string;

  constructor(private readonly configService: ConfigService) {
    this.fromEmail = this.configService.get<string>(
      'email.emailFrom',
      'noreply@calendar.app',
    );
    this.appUrl = this.configService.get<string>(
      'email.appUrl',
      'http://localhost:3000',
    );

    // Initialize nodemailer transporter
    this.transporter = nodemailer.createTransport({
      host: this.configService.get<string>('email.smtpHost'),
      port: this.configService.get<number>('email.smtpPort', 587),
      secure: this.configService.get<boolean>('email.smtpSecure', false),
      auth: {
        user: this.configService.get<string>('email.smtpUser'),
        pass: this.configService.get<string>('email.smtpPass'),
      },
    });
  }

  async sendActivationEmail(
    email: string,
    fullName: string,
    activationToken: string,
  ): Promise<void> {
    const activationUrl = `${this.appUrl}/auth/activate/${activationToken}`;

    const subject = 'Activate Your Account - Appointment Calendar';
    const html = `<!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background: #4F46E5; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
            .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 8px 8px; }
            .button { display: inline-block; background: #4F46E5; color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; margin: 20px 0; }
            .footer { text-align: center; margin-top: 20px; color: #666; font-size: 12px; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>Welcome to Appointment Calendar!</h1>
            </div>
            <div class="content">
              <p>Hello <strong>${fullName}</strong>,</p>
              <p>Thank you for registering! Please click the button below to activate your account:</p>
              <p style="text-align: center;">
                <a href="${activationUrl}" class="button">Activate My Account</a>
              </p>
              <p>Or copy and paste this link into your browser:</p>
              <p style="word-break: break-all; color: #4F46E5;">${activationUrl}</p>
              <p>This link will expire in 24 hours.</p>
              <p>If you didn't create an account, you can safely ignore this email.</p>
            </div>
            <div class="footer">
              <p>&copy; ${new Date().getFullYear()} Appointment Calendar. All rights reserved.</p>
            </div>
          </div>
        </body>
      </html>`;

    const text = `Hello ${fullName},

      Thank you for registering! Please click the link below to activate your account:
      ${activationUrl}

      This link will expire in 24 hours.

      If you didn't create an account, you can safely ignore this email.`;

    try {
      await this.transporter.sendMail({
        from: this.fromEmail,
        to: email,
        subject,
        text,
        html,
      });
      this.logger.log(`Activation email sent to ${email}`);
    } catch (error) {
      this.logger.error(`Failed to send activation email to ${email}`, error);
      // In development, log the activation URL
      if (this.configService.get<string>('app.nodeEnv') === 'development') {
        this.logger.debug(`Activation URL: ${activationUrl}`);
      }
    }
  }

  async sendAppointmentNotification(
    email: string,
    fullName: string,
    subject: string,
    message: string,
  ): Promise<void> {
    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background: #4F46E5; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
            .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 8px 8px; }
            .footer { text-align: center; margin-top: 20px; color: #666; font-size: 12px; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>Appointment Calendar</h1>
            </div>
            <div class="content">
              <p>Hello <strong>${fullName}</strong>,</p>
              ${message}
            </div>
            <div class="footer">
              <p>&copy; ${new Date().getFullYear()} Appointment Calendar. All rights reserved.</p>
            </div>
          </div>
        </body>
      </html>
    `;

    try {
      await this.transporter.sendMail({
        from: this.fromEmail,
        to: email,
        subject,
        html,
      });
      this.logger.log(`Notification email sent to ${email}`);
    } catch (error) {
      this.logger.error(`Failed to send notification email to ${email}`, error);
    }
  }
}
