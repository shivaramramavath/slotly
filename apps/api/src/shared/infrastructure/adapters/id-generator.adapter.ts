import { ulid } from 'ulid';
import type { IIdGenerator } from '../../domain/ports/id-generator.port.js';

export class UlidGenerator implements IIdGenerator {
  nextId(): string {
    return ulid();
  }
}
