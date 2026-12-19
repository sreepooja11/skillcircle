import dotenv from 'dotenv';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';

dotenv.config();

const runtimeJwtFallback = crypto.randomBytes(32).toString('hex');

export const config = {
  port: Number(process.env.PORT) || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  appUrl: process.env.APP_URL || '',
  mongodbUri: (process.env.MONGODB_URI || '').trim(),
  jwtSecret: (process.env.JWT_SECRET || '').trim() || runtimeJwtFallback,
  jwtFallbackActive: !(process.env.JWT_SECRET || '').trim(),
  adminSetupPassword: (process.env.ADMIN_SETUP_PASSWORD || '').trim(),
  livekitUrl: (process.env.LIVEKIT_URL || '').trim(),
  livekitApiKey: (process.env.LIVEKIT_API_KEY || '').trim(),
  livekitApiSecret: (process.env.LIVEKIT_API_SECRET || '').trim(),
  cloudinaryCloudName: (process.env.CLOUDINARY_CLOUD_NAME || '').trim(),
  cloudinaryApiKey: (process.env.CLOUDINARY_API_KEY || '').trim(),
  cloudinaryApiSecret: (process.env.CLOUDINARY_API_SECRET || '').trim(),
  smtpHost: (process.env.SMTP_HOST || '').trim(),
  smtpPort: Number(process.env.SMTP_PORT) || 587,
  smtpUser: (process.env.SMTP_USER || '').trim(),
  smtpPass: (process.env.SMTP_PASS || '').trim(),
  smtpFrom: (process.env.SMTP_FROM || '').trim(),
  dataDir: path.resolve(process.cwd(), 'data'),
  uploadDir: path.resolve(process.cwd(), 'uploads'),
  missedSessionSuspensionLimit: 5,
  gracePeriodHours: 24,
};

if (!fs.existsSync(config.dataDir)) {
  fs.mkdirSync(config.dataDir, { recursive: true });
}
if (!fs.existsSync(config.uploadDir)) {
  fs.mkdirSync(config.uploadDir, { recursive: true });
}

export function getServiceStatus() {
  return {
    database: {
      configured: Boolean(config.mongodbUri),
      mode: config.mongodbUri ? 'mongodb-atlas' : 'local-preview-store',
      requiredEnv: ['MONGODB_URI'],
    },
    livekit: {
      configured: Boolean(config.livekitUrl && config.livekitApiKey && config.livekitApiSecret),
      url: config.livekitUrl || null,
      requiredEnv: ['LIVEKIT_URL', 'LIVEKIT_API_KEY', 'LIVEKIT_API_SECRET'],
    },
    cloudinary: {
      configured: Boolean(
        config.cloudinaryCloudName && config.cloudinaryApiKey && config.cloudinaryApiSecret
      ),
      requiredEnv: ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'],
    },
    email: {
      configured: Boolean(config.smtpHost && config.smtpUser && config.smtpPass),
      requiredEnv: ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM'],
    },
  };
}
