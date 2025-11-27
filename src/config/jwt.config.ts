import { registerAs } from '@nestjs/config';

export default registerAs('jwt', () => ({
  accessSecret:
    process.env.JWT_ACCESS_SECRET || 'default-secret-change-me-in-production',
  accessTokenExpiresIn: parseInt(
    process.env.JWT_ACCESS_TOKEN_EXPIRES_IN || '900',
    10,
  ),
  refreshTokenExpiresIn: parseInt(
    process.env.JWT_REFRESH_TOKEN_EXPIRES_IN || '604800',
    10,
  ),
  activationTokenExpiresIn: parseInt(
    process.env.ACTIVATION_TOKEN_EXPIRES_IN || '86400',
    10,
  ),
  refreshSecret: process.env.JWT_REFRESH_SECRET || 'default-secret',
}));
