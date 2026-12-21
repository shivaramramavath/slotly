export type ValidationStage = 'blueprint' | 'candidate' | 'final';
export type RuleSeverity = 'blocking' | 'warning' | 'info';

export interface ValidationRuleIssue {
  ruleId: string;
  severity: RuleSeverity;
  message: string;
}

export interface ValidationRule<TContext = unknown> {
  readonly id: string;
  readonly stage: ValidationStage;
  readonly severity: RuleSeverity;
  evaluate(ctx: TContext): ValidationRuleIssue[];
}

export class ValidationRuleRegistry<TContext = unknown> {
  private readonly rules: Array<ValidationRule<TContext>> = [];

  register(rule: ValidationRule<TContext>): void {
    this.rules.push(rule);
  }

  runStage(stage: ValidationStage, ctx: TContext): ValidationRuleIssue[] {
    const issues: ValidationRuleIssue[] = [];
    for (const rule of this.rules) {
      if (rule.stage === stage) {
        issues.push(...rule.evaluate(ctx));
      }
    }
    return issues;
  }

  listRules(stage?: ValidationStage): ReadonlyArray<ValidationRule<TContext>> {
    return stage ? this.rules.filter((r) => r.stage === stage) : [...this.rules];
  }
}
