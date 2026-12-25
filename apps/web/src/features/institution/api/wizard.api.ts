import type {
  FirstProjectStubInput,
  InstitutionStructureInput,
  InstitutionType,
  SetupProgress,
  StructureLevel,
  WizardDraftSave,
  WizardStep1Submit,
} from '@slotly/contracts';
import { apiFetch } from '@/shared/api/api-client';

export interface WizardInstitutionDto {
  _id: string;
  name: string;
  shortCode: string;
  type: InstitutionType;
  address?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  contactEmail?: string;
  contactPhone?: string;
  website?: string;
  timezone?: string;
  v?: number;
}

export interface WizardPayload {
  institution: WizardInstitutionDto;
  structure: InstitutionStructureInput & { defaultsVersion: number };
  progress: SetupProgress;
  version: number;
}

export const wizardQueryKeys = {
  wizard: ['setup', 'wizard'] as const,
  resourceCounts: ['resources', 'counts'] as const,
};

export function fetchWizardState(): Promise<WizardPayload> {
  return apiFetch<WizardPayload>('/setup/wizard');
}

export function fetchResourceCounts(): Promise<{ faculty: number; subjects: number; rooms: number }> {
  return apiFetch<{ faculty: number; subjects: number; rooms: number }>('/resources/counts');
}

export function fetchStructurePreset(type: InstitutionType): Promise<{ levels: StructureLevel[] }> {
  return apiFetch<{ levels: StructureLevel[] }>(
    `/structure/preset?type=${encodeURIComponent(type)}`,
  );
}

export function checkShortCodeAvailability(
  code: string,
): Promise<{ available: boolean; normalized: string }> {
  return apiFetch<{ available: boolean; normalized: string }>(
    `/setup/wizard/check-short-code?code=${encodeURIComponent(code)}`,
  );
}

export function saveWizardDraft(
  payload: WizardDraftSave,
): Promise<{ progress: SetupProgress; version: number }> {
  return apiFetch<{ progress: SetupProgress; version: number }>('/setup/wizard/draft', {
    method: 'PATCH',
    body: payload,
  });
}

export function submitWizardStep1(
  payload: WizardStep1Submit,
): Promise<{ progress: SetupProgress; version: number; institution: WizardInstitutionDto }> {
  return apiFetch<{
    progress: SetupProgress;
    version: number;
    institution: WizardInstitutionDto;
  }>('/setup/wizard/step-1', {
    method: 'POST',
    body: payload,
  });
}

export function submitWizardStep2(
  payload: InstitutionStructureInput,
): Promise<{ progress: SetupProgress }> {
  return apiFetch<{ progress: SetupProgress }>('/setup/wizard/step-2', {
    method: 'POST',
    body: payload,
  });
}

export function submitWizardStep3(): Promise<{ progress: SetupProgress }> {
  return apiFetch<{ progress: SetupProgress }>('/setup/wizard/step-3', {
    method: 'POST',
  });
}

export function submitWizardStep4(
  payload: FirstProjectStubInput,
): Promise<{ project: { name: string; status: string }; progress: SetupProgress }> {
  return apiFetch<{ project: { name: string; status: string }; progress: SetupProgress }>(
    '/setup/wizard/step-4',
    {
      method: 'POST',
      body: payload,
    },
  );
}
