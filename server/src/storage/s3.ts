import { Buffer } from 'node:buffer';
import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { S3Client, PutObjectCommand, DeleteObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl as getS3SignedUrl } from '@aws-sdk/s3-request-presigner';
import type { StorageAdapter, UploadedObject } from './types';

export interface S3StorageOptions {
  bucket: string;
  region?: string;
  endpoint?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  forcePathStyle?: boolean;
  signedUrlExpiresInSeconds?: number;
  publicBaseUrl?: string;
}

export class S3StorageAdapter implements StorageAdapter {
  private readonly bucket: string;
  private readonly client: S3Client;
  private readonly defaultSignedUrlTtl: number;
  private readonly publicBaseUrl: string | null;

  constructor(options: S3StorageOptions) {
    this.bucket = options.bucket;
    this.client = new S3Client({
      region: options.region,
      endpoint: options.endpoint,
      forcePathStyle: options.forcePathStyle,
      credentials:
        options.accessKeyId && options.secretAccessKey
          ? {
              accessKeyId: options.accessKeyId,
              secretAccessKey: options.secretAccessKey
            }
          : undefined
    });
    this.defaultSignedUrlTtl = options.signedUrlExpiresInSeconds ?? 300;
    this.publicBaseUrl = options.publicBaseUrl ?? this.deriveDefaultPublicBase(options);
  }

  private deriveDefaultPublicBase(options: S3StorageOptions): string | null {
    if (options.endpoint) {
      return null;
    }
    if (!options.region) {
      return `https://${this.bucket}.s3.amazonaws.com`;
    }
    return `https://${this.bucket}.s3.${options.region}.amazonaws.com`;
  }

  async upload(options: { key: string; contentType: string; body: NodeJS.ReadableStream | Buffer; visibility?: 'public' | 'private' }): Promise<UploadedObject> {
    const body = Buffer.isBuffer(options.body)
      ? options.body
      : (options.body as Readable);

    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: options.key,
        Body: body,
        ContentType: options.contentType,
        ACL: options.visibility === 'public' ? 'public-read' : 'private'
      })
    );

    return {
      key: options.key
    };
  }

  async delete(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key
      })
    );
  }

  async getSignedUrl(key: string, expiresInSeconds: number = this.defaultSignedUrlTtl): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key
    });
    return getS3SignedUrl(this.client, command, { expiresIn: expiresInSeconds });
  }

  resolveUrl(key: string): string | null {
    if (this.publicBaseUrl) {
      return `${this.publicBaseUrl.replace(/\/+$/, '')}/${key.replace(/^\/+/, '')}`;
    }
    return null;
  }
}

export const createS3ObjectKey = (prefix: string, filename: string) => {
  const safePrefix = prefix.replace(/\/+$/, '');
  const ext = filename.includes('.') ? filename.slice(filename.lastIndexOf('.')) : '';
  return `${safePrefix}/${randomUUID()}${ext}`;
};
