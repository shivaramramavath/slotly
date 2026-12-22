import type { InstitutionType, SetupProgress } from '@slotly/contracts';

export interface InstitutionTypeMeta {
  value: InstitutionType;
  label: string;
  description: string;
}

export const INSTITUTION_TYPE_OPTIONS: readonly InstitutionTypeMeta[] = [
  {
    value: 'University',
    label: 'University',
    description: 'Multi-department campus with programs, years, semesters & sections',
  },
  {
    value: 'College',
    label: 'College',
    description: 'Degree college with departments, programs, semesters & sections',
  },
  {
    value: 'School',
    label: 'School',
    description: 'K-12 classes and sections with fixed classrooms',
  },
  {
    value: 'Coaching Centre',
    label: 'Coaching Centre',
    description: 'Courses and student batches across flexible slots',
  },
  {
    value: 'Sections Only',
    label: 'Sections Only',
    description: 'Flat list of sections with no parent hierarchy',
  },
  {
    value: 'Custom',
    label: 'Custom',
    description: 'Pick and rename hierarchy levels yourself in Step 2',
  },
];

export interface CountryDialOption {
  code: string;
  dial: string;
  label: string;
}

export const COUNTRY_DIAL_OPTIONS: readonly CountryDialOption[] = [
  { code: 'IN', dial: '+91', label: 'IN (+91)' },
  { code: 'US', dial: '+1', label: 'US/CA (+1)' },
  { code: 'GB', dial: '+44', label: 'UK (+44)' },
  { code: 'AE', dial: '+971', label: 'UAE (+971)' },
  { code: 'SG', dial: '+65', label: 'SG (+65)' },
  { code: 'AU', dial: '+61', label: 'AU (+61)' },
];

export function defaultDialCodeForTimezone(timezone?: string): string {
  if (!timezone) return '+91';
  if (timezone.startsWith('America/')) return '+1';
  if (timezone === 'Europe/London') return '+44';
  if (timezone === 'Asia/Dubai') return '+971';
  if (timezone === 'Asia/Singapore') return '+65';
  if (timezone.startsWith('Australia/')) return '+61';
  return '+91';
}

export function splitPhoneWithDialCode(
  phone: string | undefined,
  fallbackDial: string,
): { dialCode: string; localNumber: string } {
  const raw = (phone ?? '').trim();
  if (!raw) return { dialCode: fallbackDial, localNumber: '' };
  for (const opt of COUNTRY_DIAL_OPTIONS) {
    if (raw.startsWith(opt.dial)) {
      return {
        dialCode: opt.dial,
        localNumber: raw.slice(opt.dial.length).trim(),
      };
    }
  }
  return { dialCode: fallbackDial, localNumber: raw };
}

export function deriveInitialWizardStep(progress: SetupProgress): 1 | 2 | 3 | 4 | 5 {
  if (progress.completedAt || progress.firstProject === 'DONE') return 5;
  if (progress.currentStep && progress.currentStep >= 1 && progress.currentStep <= 4) {
    return progress.currentStep as 1 | 2 | 3 | 4;
  }
  if (progress.profile !== 'DONE') return 1;
  if (progress.structure !== 'DONE') return 2;
  if (progress.resources !== 'DONE') return 3;
  return 4;
}
