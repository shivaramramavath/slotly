import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { evaluateBlueprint, evaluateCandidate, evaluateFinal, summarizeValidation } from './index.js';

describe('@slotly/validation', () => {
  it('treats warnings as non-blocking and blocking issues as invalid', () => {
    const warnOnly = summarizeValidation([
      { ruleId: 'SOFT_PREF', severity: 'WARNING', message: 'Suboptimal gap' },
    ]);
    expect(warnOnly.valid).toBe(true);
    expect(warnOnly.warningCount).toBe(1);

    const withBlocking = summarizeValidation([
      { ruleId: 'NO_DOUBLE_BOOK', severity: 'BLOCKING', message: 'Conflict' },
    ]);
    expect(withBlocking.valid).toBe(false);
    expect(withBlocking.blockingCount).toBe(1);
  });

  it('evaluates golden fixtures (blocked -> ready) with readiness increase', () => {
    const blocked = JSON.parse(
      readFileSync(resolve(import.meta.dirname, '../fixtures/aditya-blocked.json'), 'utf8'),
    );
    const ready = JSON.parse(
      readFileSync(resolve(import.meta.dirname, '../fixtures/aditya-ready.json'), 'utf8'),
    );

    const rBlocked = evaluateBlueprint(blocked.snapshot, blocked.state);
    expect(rBlocked.valid).toBe(blocked.expected.valid);
    expect(rBlocked.blockingCount).toBe(blocked.expected.blockingCount);
    expect(rBlocked.warningCount).toBe(blocked.expected.warningCount);
    expect(rBlocked.issues.some((i) => i.message.includes('Project work'))).toBe(true);

    const rReady = evaluateBlueprint(ready.snapshot, ready.state);
    expect(rReady.valid).toBe(ready.expected.valid);
    expect(rReady.blockingCount).toBe(ready.expected.blockingCount);
    expect(rReady.warningCount).toBe(ready.expected.warningCount);
    expect(rReady.readinessPercent).toBeGreaterThan(rBlocked.readinessPercent);
    expect(rReady.readinessPercent).toBe(92);
  });

  it('evaluates candidate & final golden fixtures (valid vs tampered Option C faculty conflict)', () => {
    const golden = JSON.parse(
      readFileSync(resolve(import.meta.dirname, '../fixtures/candidate-golden.json'), 'utf8'),
    );
    const { snapshot, state, validCells, tamperedOptionCCells } = golden.cseFeasible;

    const validReport = evaluateCandidate(snapshot, state, validCells);
    expect(validReport.valid).toBe(true);
    expect(validReport.hardViolationCount).toBe(0);
    expect(validReport.metrics.overallScore).toBeGreaterThan(70);
    expect(validReport.metrics.studentGaps).toBe(0);

    const invalidReport = evaluateFinal(snapshot, state, tamperedOptionCCells);
    expect(invalidReport.valid).toBe(false);
    expect(invalidReport.hardViolationCount).toBeGreaterThanOrEqual(1);
    expect(invalidReport.issues.some((i) => i.ruleId === 'HARD_NO_FACULTY_CONFLICT')).toBe(true);
  });
});
