import type * as React from 'react';
import type { SyncStatus } from '@/stores/blueprint-store';

export interface WorkflowStepItem {
  key: string;
  label: string;
  status: 'done' | 'current' | 'pending' | 'error';
  lockedReason?: string;
}

export interface HeaderMoreAction {
  id: string;
  label: string;
  icon: React.ReactNode;
  onSelect: () => void;
  disabled?: boolean;
}

export interface SyncStatusInfo {
  kind: 'saved' | 'saving' | 'offline' | 'failed';
  label: string;
  pendingCount: number;
}

const PROJECT_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Draft',
  IN_PROGRESS: 'In progress',
  READY_TO_PUBLISH: 'Ready',
  PUBLISHED: 'Published',
  ARCHIVED: 'Archived',
};

export function formatProjectStatusLabel(status: string): string {
  const key = status.trim().toUpperCase();
  return PROJECT_STATUS_LABELS[key] ?? status.replace(/_/g, ' ').toLowerCase();
}

export function mapSyncStatus(syncStatus: SyncStatus, pendingCount = 0): SyncStatusInfo {
  if (syncStatus === 'Saving...') {
    return { kind: 'saving', label: 'Saving', pendingCount };
  }
  if (syncStatus === 'Offline, will sync') {
    return { kind: 'offline', label: 'Offline', pendingCount };
  }
  if (syncStatus === 'Conflict, resolving') {
    return { kind: 'failed', label: 'Sync failed', pendingCount };
  }
  return { kind: 'saved', label: 'Saved', pendingCount: 0 };
}
