import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootEnvPath = path.resolve(__dirname, '../../.env');
dotenv.config({ path: rootEnvPath });
dotenv.config();

const isProduction = process.env.NODE_ENV === 'production';

function requireSecret(name: string, fallback: string): string {
  const value = process.env[name];
  if (value && value.trim().length > 0) {
    return value;
  }
  if (isProduction) {
    throw new Error(`Missing required environment variable in production: ${name}`);
  }
  return fallback;
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction,
  isTest: process.env.NODE_ENV === 'test',
  port: Number(process.env.PORT) || 5000,
  appBaseUrl: process.env.APP_BASE_URL || 'http://localhost:5173',
  mongodbUri:
    process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/offline_field_issue_tracker',
  mongodbTestUri:
    process.env.MONGODB_TEST_URI ||
    'mongodb://127.0.0.1:27017/offline_field_issue_tracker_test',
  jwtSecret: requireSecret('JWT_SECRET', 'dev-only-jwt-secret-change-before-production-32ch'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  cookieName: process.env.COOKIE_NAME || 'ofit_token',
  cookieSecure: process.env.COOKIE_SECURE === 'true' || isProduction,
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  offlineSessionTtlHours: Number(process.env.OFFLINE_SESSION_TTL_HOURS) || 72,
  resetTokenTtlMinutes: Number(process.env.RESET_TOKEN_TTL_MINUTES) || 30,
  adminEmail: process.env.ADMIN_EMAIL || '',
  adminInitialPassword: process.env.ADMIN_INITIAL_PASSWORD || '',
  adminName: process.env.ADMIN_NAME || 'System Administrator',
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.EMAIL_FROM || '',
  },
  allowSeed: process.env.ALLOW_SEED === 'true' && !isProduction,
};
