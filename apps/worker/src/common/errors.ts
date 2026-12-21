import { UnrecoverableError } from 'bullmq';

export class PermanentJobError extends UnrecoverableError {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'PermanentJobError';
    this.code = code;
  }
}

export function isPermanentError(err: unknown): boolean {
  return err instanceof PermanentJobError || err instanceof UnrecoverableError;
}
