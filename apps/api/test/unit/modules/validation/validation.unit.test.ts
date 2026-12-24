import { describe, expect, it } from 'vitest';
import { ValidationRuleRegistry, type ValidationRule } from '../../../../src/modules/validation/domain/rule-registry.js';

describe('ValidationRuleRegistry (OCP)', () => {
  it('supports registering a new dummy rule without editing existing classes', () => {
    const registry = new ValidationRuleRegistry<{ sectionsCount: number }>();

    const dummyRule: ValidationRule<{ sectionsCount: number }> = {
      id: 'DUMMY_MAX_SECTIONS',
      stage: 'blueprint',
      severity: 'warning',
      evaluate(ctx) {
        if (ctx.sectionsCount > 10) {
          return [
            {
              ruleId: this.id,
              severity: this.severity,
              message: `Too many sections (${ctx.sectionsCount})`,
            },
          ];
        }
        return [];
      },
    };

    registry.register(dummyRule);

    expect(registry.runStage('blueprint', { sectionsCount: 5 })).toEqual([]);
    const issues = registry.runStage('blueprint', { sectionsCount: 12 });
    expect(issues).toHaveLength(1);
    expect(issues[0]?.ruleId).toBe('DUMMY_MAX_SECTIONS');
    expect(registry.runStage('final', { sectionsCount: 12 })).toEqual([]);
  });
});
