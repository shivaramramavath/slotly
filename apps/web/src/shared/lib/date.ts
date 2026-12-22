import { formatDistanceToNow } from 'date-fns';
import { formatInTimeZone } from 'date-fns-tz';

const DEFAULT_TZ = 'Asia/Kolkata';

export function formatInstitutionDate(
  input: Date | string | number,
  pattern = 'dd MMM yyyy, HH:mm',
  timeZone: string = DEFAULT_TZ,
): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return 'Not available';
  return formatInTimeZone(date, timeZone, pattern);
}

export function formatRelativeDate(input: Date | string | number): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return 'Not available';
  return formatDistanceToNow(date, { addSuffix: true });
}
