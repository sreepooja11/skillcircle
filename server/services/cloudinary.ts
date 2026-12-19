import { v2 as cloudinary } from 'cloudinary';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { config } from '../config.ts';

const isConfigured = Boolean(
  config.cloudinaryCloudName && config.cloudinaryApiKey && config.cloudinaryApiSecret
);

if (isConfigured) {
  cloudinary.config({
    cloud_name: config.cloudinaryCloudName,
    api_key: config.cloudinaryApiKey,
    api_secret: config.cloudinaryApiSecret,
    secure: true,
  });
}

const ALLOWED_EXTENSIONS: Record<string, { ext: string; mediaType: 'image' | 'video' | 'audio' }> = {
  'image/jpeg': { ext: '.jpg', mediaType: 'image' },
  'image/png': { ext: '.png', mediaType: 'image' },
  'image/webp': { ext: '.webp', mediaType: 'image' },
  'image/gif': { ext: '.gif', mediaType: 'image' },
  'video/mp4': { ext: '.mp4', mediaType: 'video' },
  'video/webm': { ext: '.webm', mediaType: 'video' },
  'audio/webm': { ext: '.webm', mediaType: 'audio' },
  'audio/mpeg': { ext: '.mp3', mediaType: 'audio' },
  'audio/mp4': { ext: '.m4a', mediaType: 'audio' },
  'audio/ogg': { ext: '.ogg', mediaType: 'audio' },
  'audio/wav': { ext: '.wav', mediaType: 'audio' },
};

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB

export function isAllowedMime(mime: string): boolean {
  return Object.prototype.hasOwnProperty.call(ALLOWED_EXTENSIONS, mime.toLowerCase());
}

export interface UploadResult {
  url: string;
  mediaType: 'image' | 'video' | 'audio';
  provider: 'cloudinary' | 'local-preview';
  bytes: number;
}

export async function uploadMediaBuffer(
  buffer: Buffer,
  mimeType: string,
  folder = 'skillcircle'
): Promise<UploadResult> {
  const normalizedMime = mimeType.toLowerCase().split(';')[0].trim();
  const meta = ALLOWED_EXTENSIONS[normalizedMime];
  if (!meta) {
    throw new Error('Unsupported file type. Allowed: JPG, PNG, WebP, GIF, MP4, WebM, MP3, M4A, OGG, WAV.');
  }
  if (buffer.length > MAX_UPLOAD_BYTES) {
    throw new Error('File exceeds the 20 MB upload limit.');
  }

  if (isConfigured) {
    const resourceType = meta.mediaType === 'image' ? 'image' : 'video'; // Cloudinary serves audio under video resource_type
    const uploaded = await new Promise<{ secure_url: string; bytes: number }>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder,
          resource_type: resourceType,
          overwrite: false,
        },
        (error, result) => {
          if (error || !result) return reject(error || new Error('Cloudinary upload failed'));
          resolve({ secure_url: result.secure_url, bytes: result.bytes });
        }
      );
      stream.end(buffer);
    });

    return {
      url: uploaded.secure_url,
      mediaType: meta.mediaType,
      provider: 'cloudinary',
      bytes: uploaded.bytes,
    };
  }

  // Local validated storage fallback when Cloudinary API keys are not yet configured
  const filename = `${Date.now()}-${crypto.randomBytes(10).toString('hex')}${meta.ext}`;
  const targetPath = path.resolve(config.uploadDir, filename);
  if (!targetPath.startsWith(config.uploadDir + path.sep)) {
    throw new Error('Invalid upload target path');
  }
  fs.writeFileSync(targetPath, buffer);

  return {
    url: `/uploads/${filename}`,
    mediaType: meta.mediaType,
    provider: 'local-preview',
    bytes: buffer.length,
  };
}
