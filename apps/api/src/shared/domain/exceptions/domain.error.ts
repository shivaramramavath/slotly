export class DomainError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly httpStatus: number = 400,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class DomainNotFoundError extends DomainError {
  constructor(message: string, code = 'NOT_FOUND', details?: unknown) {
    super(code, message, 404, details);
  }
}

export class DomainConflictError extends DomainError {
  constructor(message: string, code = 'CONFLICT', details?: unknown) {
    super(code, message, 409, details);
  }
}

export class DomainValidationError extends DomainError {
  constructor(message: string, code = 'VALIDATION_FAILED', details?: unknown) {
    super(code, message, 400, details);
  }
}

export class DomainForbiddenError extends DomainError {
  constructor(message: string, code = 'FORBIDDEN', details?: unknown) {
    super(code, message, 403, details);
  }
}

export class DomainUnauthorizedError extends DomainError {
  constructor(message: string, code = 'UNAUTHORIZED', details?: unknown) {
    super(code, message, 401, details);
  }
}

export class DomainRateLimitError extends DomainError {
  constructor(message: string, details?: unknown) {
    super('RATE_LIMITED', message, 429, details);
  }
}
