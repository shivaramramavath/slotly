import { ulid } from 'ulid';
import type { IIdGenerator } from '../../application/interfaces/id-generator.port.js';

export class UlidGenerator implements IIdGenerator {
  nextId(): string {
    return ulid();
  }
}
