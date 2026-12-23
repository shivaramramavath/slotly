import {
  ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { ErrorCode, ErrorResponse } from '@slotly/contracts';
import type { Response } from 'express';
import { DomainError, DomainRateLimitError } from '../../domain/exceptions/domain.error.js';
import type { RequestWithId } from '../middleware/request-id.middleware.js';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  constructor(private readonly isProd = false) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<RequestWithId>();
    const requestId = req.requestId ?? 'unknown';

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code: ErrorCode = 'INTERNAL_ERROR';
    let message = 'An unexpected error occurred';
    let details: unknown;

    if (exception instanceof DomainError) {
      status = exception.httpStatus;
      code = exception.code as ErrorCode;
      message = exception.message;
      details = exception.details;
      if (exception instanceof DomainRateLimitError) {
        res.setHeader('Retry-After', '900');
      }
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else if (typeof body === 'object' && body !== null) {
        const obj = body as Record<string, unknown>;
        if (typeof obj.code === 'string') {
          code = obj.code as ErrorCode;
        } else {
          code = this.mapStatusToCode(status);
        }
        message =
          typeof obj.message === 'string'
            ? obj.message
            : Array.isArray(obj.message)
              ? obj.message.join(', ')
              : exception.message;
        if ('details' in obj) {
          details = obj.details;
        }
      }
    } else if (exception instanceof Error) {
      if (!this.isProd) {
        details = { hint: exception.message };
      }
      message = this.isProd ? 'An unexpected error occurred' : exception.message;
    }

    const payload: ErrorResponse = {
      code,
      message,
      ...(details !== undefined ? { details } : {}),
      requestId,
    };

    res.status(status).json(payload);
  }

  private mapStatusToCode(status: number): ErrorCode {
    switch (status) {
      case HttpStatus.BAD_REQUEST:
        return 'VALIDATION_FAILED';
      case HttpStatus.UNAUTHORIZED:
        return 'UNAUTHORIZED';
      case HttpStatus.FORBIDDEN:
        return 'FORBIDDEN';
      case HttpStatus.NOT_FOUND:
        return 'NOT_FOUND';
      case HttpStatus.CONFLICT:
        return 'CONFLICT';
      case HttpStatus.TOO_MANY_REQUESTS:
        return 'RATE_LIMITED';
      case HttpStatus.SERVICE_UNAVAILABLE:
        return 'SERVICE_UNAVAILABLE';
      default:
        return 'INTERNAL_ERROR';
    }
  }
}
