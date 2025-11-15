export interface UploadedObject {
  key: string;
  url?: string;
}

export type StorageVisibility = 'public' | 'private';

export interface StorageAdapter {
  upload: (options: {
    key: string;
    contentType: string;
    body: NodeJS.ReadableStream | Buffer;
    visibility?: StorageVisibility;
  }) => Promise<UploadedObject>;
  delete: (key: string) => Promise<void>;
  getSignedUrl: (key: string, expiresInSeconds: number) => Promise<string>;
  resolveUrl: (key: string) => string | null;
}

export type StorageProvider = 'local' | 's3';
