import { createHmac, createHash } from 'node:crypto';
import type { IObjectStorage } from '../../shared/application/interfaces/object-storage.port.js';

export interface MinioConfig {
  endpoint: string;
  bucket: string;
  accessKey: string;
  secretKey: string;
  region?: string;
}

/**
 * Lightweight S3v4-signed HTTP adapter for MinIO / S3-compatible object storage.
 */
export class MinioObjectStorageAdapter implements IObjectStorage {
  private readonly region: string;
  private bucketEnsured = false;

  constructor(private readonly cfg: MinioConfig) {
    this.region = cfg.region ?? 'us-east-1';
  }

  private signHeaders(method: string, path: string, payloadHash: string, extra: Record<string, string> = {}): Record<string, string> {
    const url = new URL(this.cfg.endpoint);
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const host = url.host;

    const headers: Record<string, string> = {
      host,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      ...extra,
    };
    const sortedKeys = Object.keys(headers).sort();
    const canonicalHeaders = sortedKeys.map((k) => `${k}:${headers[k]}\n`).join('');
    const signedHeaders = sortedKeys.join(';');

    const canonicalRequest = [
      method,
      path,
      '',
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join('\n');

    const scope = `${dateStamp}/${this.region}/s3/aws4_request`;
    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      scope,
      createHash('sha256').update(canonicalRequest).digest('hex'),
    ].join('\n');

    const kDate = createHmac('sha256', `AWS4${this.cfg.secretKey}`).update(dateStamp).digest();
    const kRegion = createHmac('sha256', kDate).update(this.region).digest();
    const kService = createHmac('sha256', kRegion).update('s3').digest();
    const kSigning = createHmac('sha256', kService).update('aws4_request').digest();
    const signature = createHmac('sha256', kSigning).update(stringToSign).digest('hex');

    headers.authorization = `AWS4-HMAC-SHA256 Credential=${this.cfg.accessKey}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
    return headers;
  }

  private async ensureBucket(): Promise<void> {
    if (this.bucketEnsured) return;
    const path = `/${this.cfg.bucket}`;
    const emptyHash = createHash('sha256').update('').digest('hex');
    const headers = this.signHeaders('PUT', path, emptyHash);
    await fetch(`${this.cfg.endpoint.replace(/\/$/, '')}${path}`, {
      method: 'PUT',
      headers,
    }).catch(() => undefined);
    this.bucketEnsured = true;
  }

  async putObject(key: string, body: string | Buffer, contentType = 'application/json'): Promise<void> {
    await this.ensureBucket();
    const buf = typeof body === 'string' ? Buffer.from(body, 'utf8') : body;
    const path = `/${this.cfg.bucket}/${key.replace(/^\/+/, '')}`;
    const payloadHash = createHash('sha256').update(buf).digest('hex');
    const headers = this.signHeaders('PUT', path, payloadHash, { 'content-type': contentType });
    const res = await fetch(`${this.cfg.endpoint.replace(/\/$/, '')}${path}`, {
      method: 'PUT',
      headers,
      body: new Uint8Array(buf),
    });
    if (!res.ok) {
      throw new Error(`MinIO PUT ${path} failed with ${res.status}`);
    }
  }

  async getObject(key: string): Promise<Buffer | null> {
    const path = `/${this.cfg.bucket}/${key.replace(/^\/+/, '')}`;
    const emptyHash = createHash('sha256').update('').digest('hex');
    const headers = this.signHeaders('GET', path, emptyHash);
    const res = await fetch(`${this.cfg.endpoint.replace(/\/$/, '')}${path}`, {
      method: 'GET',
      headers,
    });
    if (res.status === 404) return null;
    if (!res.ok) {
      throw new Error(`MinIO GET ${path} failed with ${res.status}`);
    }
    return Buffer.from(await res.arrayBuffer());
  }

  async deleteObject(key: string): Promise<void> {
    const path = `/${this.cfg.bucket}/${key.replace(/^\/+/, '')}`;
    const emptyHash = createHash('sha256').update('').digest('hex');
    const headers = this.signHeaders('DELETE', path, emptyHash);
    await fetch(`${this.cfg.endpoint.replace(/\/$/, '')}${path}`, {
      method: 'DELETE',
      headers,
    });
  }
}
