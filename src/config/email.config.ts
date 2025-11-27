import { registerAs } from '@nestjs/config';

export default registerAs('email', () => ({
  emailFrom: process.env.EMAIL_FROM || '',
  appUrl: process.env.APP_URL || '',
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: process.env.SMTP_PORT || '',
  smtpSecure: process.env.SMTP_SECURE || '',
  smtpUser: process.env.SMTP_USER || '',
  smtpPass: process.env.SMTP_PASS || '',
}));
