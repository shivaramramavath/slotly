export interface IObjectStorage {
  putObject(key: string, body: string | Buffer, contentType?: string): Promise<void>;
  getObject(key: string): Promise<Buffer | null>;
  deleteObject(key: string): Promise<void>;
}
