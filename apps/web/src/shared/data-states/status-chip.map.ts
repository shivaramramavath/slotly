export type StatusChipTone = 'neutral' | 'info' | 'warning' | 'error' | 'success';

export const STATUS_CHIP_MAP: Record<string, { tone: StatusChipTone; label: string }> = {
  DRAFT: { tone: 'neutral', label: 'Draft' },
  IN_PROGRESS: { tone: 'info', label: 'In Progress' },
  GENERATING: { tone: 'info', label: 'Generating' },
  READY_TO_PUBLISH: { tone: 'success', label: 'Ready to Publish' },
  PUBLISHED: { tone: 'success', label: 'Published' },
  ARCHIVED: { tone: 'neutral', label: 'Archived' },
  ACTIVE: { tone: 'success', label: 'Active' },
  SUSPENDED: { tone: 'warning', label: 'Suspended' },
  DEACTIVATED: { tone: 'error', label: 'Deactivated' },
  COMPLETED: { tone: 'success', label: 'Completed' },
  FAILED: { tone: 'error', label: 'Failed' },
  CANCELLED: { tone: 'neutral', label: 'Cancelled' },
};

export function mapStatusToChip(status: string): { tone: StatusChipTone; label: string } {
  return STATUS_CHIP_MAP[status.toUpperCase()] ?? { tone: 'neutral', label: status };
}
