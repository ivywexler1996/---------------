import { env } from '../env';
import { LocalStorageAdapter, createLocalObjectKey } from './local';
import { S3StorageAdapter, createS3ObjectKey } from './s3';
import type { StorageAdapter } from './types';

let adapter: StorageAdapter;

if (env.STORAGE_DRIVER === 's3') {
  adapter = new S3StorageAdapter({
    bucket: env.S3_BUCKET!,
    region: env.S3_REGION,
    endpoint: env.S3_ENDPOINT,
    accessKeyId: env.S3_ACCESS_KEY_ID,
    secretAccessKey: env.S3_SECRET_ACCESS_KEY,
    forcePathStyle: env.S3_FORCE_PATH_STYLE,
    signedUrlExpiresInSeconds: env.STORAGE_SIGNED_URL_EXPIRES_IN,
    publicBaseUrl: env.STORAGE_PUBLIC_BASE_URL || undefined
  });
} else {
  adapter = new LocalStorageAdapter({
    basePath: env.STORAGE_LOCAL_PATH,
    publicPrefix: env.STORAGE_LOCAL_BASE_URL
  });
}

export const storage = adapter;

export const generateKycObjectKey = (userId: string, filename: string) => {
  if (env.STORAGE_DRIVER === 's3') {
    return createS3ObjectKey(`kyc/${userId}`, filename);
  }
  return createLocalObjectKey(`documents/${userId}`, filename);
};

export const generateAvatarObjectKey = (userId: string, filename: string) => {
  if (env.STORAGE_DRIVER === 's3') {
    return createS3ObjectKey(`avatars/${userId}`, filename);
  }
  return createLocalObjectKey(`avatars/${userId}`, filename);
};

export const resolveAvatarUrl = (value: string | null): string | null => {
  if (!value) return null;
  const normalized = value.replace(/^\/+/, '').replace(/^uploads\//, '');
  const direct = storage.resolveUrl(normalized);
  if (direct) {
    return direct;
  }
  if (value.startsWith('http://') || value.startsWith('https://')) {
    return value;
  }
  if (value.startsWith('/')) {
    return value;
  }
  if (value.startsWith('uploads/')) {
    return `/${value}`;
  }
  return `/${normalized}`;
};

export const getObjectUrl = async (key: string, expiresInSeconds: number = env.STORAGE_SIGNED_URL_EXPIRES_IN) => {
  const direct = storage.resolveUrl(key);
  if (direct) {
    return direct;
  }
  return storage.getSignedUrl(key, expiresInSeconds);
};
