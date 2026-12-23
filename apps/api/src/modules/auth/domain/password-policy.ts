import { DomainValidationError } from '../../../shared/domain/exceptions/domain.error.js';

const COMMON_PASSWORDS = new Set([
  'password123',
  '12345678',
  '123456789',
  '1234567890',
  'qwerty123',
  'admin123',
  'welcome1',
  'welcome123',
  'letmein1',
  'abc12345',
  'iloveyou1',
  'monkey123',
  'dragon123',
  'passw0rd',
]);

export function assertStrongPassword(password: string): void {
  if (password.length < 8 || !/\d/.test(password)) {
    throw new DomainValidationError(
      'Password must be at least 8 characters and include a number',
      'WEAK_PASSWORD',
    );
  }
  if (COMMON_PASSWORDS.has(password.toLowerCase())) {
    throw new DomainValidationError(
      'Please choose a less common password',
      'COMMON_PASSWORD',
    );
  }
}
