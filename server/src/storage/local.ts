import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { StorageAdapter, UploadedObject } from './types';

export interface LocalStorageOptions {
  basePath: string;
  publicPrefix?: string;
}

const ensureDir = (dir: string) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
};

export class LocalStorageAdapter implements StorageAdapter {
  private readonly basePath: string;
  private readonly publicPrefix: string | null;

  constructor(options: LocalStorageOptions) {
    this.basePath = options.basePath;
    ensureDir(this.basePath);
    this.publicPrefix = options.publicPrefix ?? null;
  }

  async upload(options: { key: string; contentType: string; body: NodeJS.ReadableStream | Buffer; visibility?: 'public' | 'private' }): Promise<UploadedObject> {
    const filePath = path.join(this.basePath, options.key);
    ensureDir(path.dirname(filePath));

    if (Buffer.isBuffer(options.body)) {
      await fs.promises.writeFile(filePath, options.body);
    } else {
      await new Promise<void>((resolve, reject) => {
        const writeStream = fs.createWriteStream(filePath);
        const stream = options.body as NodeJS.ReadableStream;
        stream.pipe(writeStream);
        writeStream.on('finish', resolve);
        writeStream.on('error', reject);
      });
    }

    const url = this.resolveUrl(options.key);
    return url ? { key: options.key, url } : { key: options.key };
  }

  async delete(key: string): Promise<void> {
    const filePath = path.join(this.basePath, key);
    await fs.promises.unlink(filePath).catch(() => {
      // Ignore missing files
    });
  }

  async getSignedUrl(key: string, _expiresInSeconds: number): Promise<string> {
    const url = this.resolveUrl(key);
    if (!url) {
      throw new Error('Local storage does not support signed URLs without public prefix.');
    }
    return url;
  }

  resolveUrl(key: string): string | null {
    if (!this.publicPrefix) {
      return null;
    }
    return `${this.publicPrefix.replace(/\/+$/, '')}/${key.replace(/^\/+/, '')}`;
  }
}

export const createLocalObjectKey = (prefix: string, filename: string) => {
  const safePrefix = prefix.replace(/\/+$/, '');
  const ext = path.extname(filename);
  const name = randomUUID();
  return `${safePrefix}/${name}${ext}`;
};
