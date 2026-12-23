import type { IObjectStorage } from '../../src/shared/application/interfaces/object-storage.port.js';

export class InMemoryObjectStorageAdapter implements IObjectStorage {
  private readonly store = new Map<string, Buffer>();

  async putObject(key: string, body: string | Buffer): Promise<void> {
    this.store.set(key, typeof body === 'string' ? Buffer.from(body, 'utf8') : Buffer.from(body));
  }

  async getObject(key: string): Promise<Buffer | null> {
    const val = this.store.get(key);
    return val ? Buffer.from(val) : null;
  }

  async deleteObject(key: string): Promise<void> {
    this.store.delete(key);
  }
}
