export type HierarchyLevelKey =
  | 'institution'
  | 'department'
  | 'program'
  | 'year'
  | 'semester'
  | 'section'
  | 'batch';

export interface BlueprintHierarchyNode {
  id: string;
  level: HierarchyLevelKey;
  label: string;
  parentId: string | null;
  strength?: number;
  meta?: Record<string, unknown>;
}

export interface HierarchyLevelConfig {
  key: HierarchyLevelKey;
  label: string;
  optional: boolean;
  enabled: boolean;
  maxCount?: number;
  allowedParents: HierarchyLevelKey[];
}

export const LEVEL_ORDER: readonly HierarchyLevelKey[] = [
  'institution',
  'department',
  'program',
  'year',
  'semester',
  'section',
  'batch',
];

export const DEFAULT_LEVEL_CONFIGS: readonly HierarchyLevelConfig[] = [
  { key: 'institution', label: 'Institution', optional: false, enabled: true, maxCount: 1, allowedParents: [] },
  { key: 'department', label: 'Department', optional: true, enabled: true, allowedParents: ['institution'] },
  { key: 'program', label: 'Program', optional: true, enabled: true, allowedParents: ['institution', 'department'] },
  { key: 'year', label: 'Year of study', optional: true, enabled: true, allowedParents: ['institution', 'department', 'program'] },
  { key: 'semester', label: 'Semester', optional: true, enabled: true, allowedParents: ['institution', 'department', 'program', 'year'] },
  { key: 'section', label: 'Section', optional: false, enabled: true, allowedParents: ['institution', 'department', 'program', 'year', 'semester'] },
  { key: 'batch', label: 'Batch', optional: true, enabled: true, allowedParents: ['section'] },
];

export function normalizeLevelKey(rawName: string): HierarchyLevelKey | null {
  const lower = rawName.trim().toLowerCase();
  if (lower.includes('instit') || lower.includes('school') || lower.includes('college')) return 'institution';
  if (lower.includes('depart')) return 'department';
  if (lower.includes('program') || lower.includes('course') || lower.includes('stream')) return 'program';
  if (lower.includes('year') || lower.includes('grade') || lower.includes('class')) return 'year';
  if (lower.includes('sem') || lower.includes('term')) return 'semester';
  if (lower.includes('sec')) return 'section';
  if (lower.includes('batch') || lower.includes('group')) return 'batch';
  return null;
}

export function buildLevelConfigsFromStructure(
  levels?: ReadonlyArray<{ name: string; enabled?: boolean; optional?: boolean }>,
): HierarchyLevelConfig[] {
  if (!levels || levels.length === 0) {
    return DEFAULT_LEVEL_CONFIGS.map((c) => ({ ...c, allowedParents: [...c.allowedParents] }));
  }

  const byKey = new Map<HierarchyLevelKey, { name: string; enabled: boolean; optional: boolean }>();
  for (const lvl of levels) {
    const key = normalizeLevelKey(lvl.name);
    if (key) {
      byKey.set(key, {
        name: lvl.name,
        enabled: lvl.enabled !== false,
        optional: lvl.optional ?? (key !== 'institution' && key !== 'section'),
      });
    }
  }

  const enabledKeys = new Set<HierarchyLevelKey>(['institution', 'section']);
  for (const [k, v] of byKey) {
    if (v.enabled) enabledKeys.add(k);
  }

  return DEFAULT_LEVEL_CONFIGS.map((def) => {
    const custom = byKey.get(def.key);
    const enabled = custom ? custom.enabled : def.enabled;
    return {
      key: def.key,
      label: custom?.name ?? def.label,
      optional: custom ? custom.optional : def.optional,
      enabled,
      maxCount: def.maxCount,
      allowedParents: def.allowedParents.filter((p) => enabledKeys.has(p)),
    };
  });
}

export function canDropUnderParent(
  childLevel: HierarchyLevelKey,
  parentLevel: HierarchyLevelKey,
  configs: readonly HierarchyLevelConfig[] = DEFAULT_LEVEL_CONFIGS,
): boolean {
  const cfg = configs.find((c) => c.key === childLevel);
  if (!cfg || !cfg.enabled) return false;
  return cfg.allowedParents.includes(parentLevel);
}
