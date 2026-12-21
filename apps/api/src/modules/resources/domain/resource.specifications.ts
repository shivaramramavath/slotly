export interface Specification<T> {
  isSatisfiedBy(candidate: T): boolean;
  readonly reason: string;
}

export class MinNotAboveMaxSpec implements Specification<{ minPeriods: number; maxPeriods: number }> {
  readonly reason = 'Minimum workload periods cannot exceed maximum workload periods.';

  isSatisfiedBy(candidate: { minPeriods: number; maxPeriods: number }): boolean {
    return candidate.minPeriods <= candidate.maxPeriods;
  }
}

export class SessionsTimesConsecutiveEqualsPeriodsSpec
  implements Specification<{ periodsPerWeek: number; sessionsPerWeek: number; consecutivePeriods: number }>
{
  readonly reason = 'sessionsPerWeek × consecutivePeriods must equal periodsPerWeek.';

  isSatisfiedBy(candidate: {
    periodsPerWeek: number;
    sessionsPerWeek: number;
    consecutivePeriods: number;
  }): boolean {
    return candidate.sessionsPerWeek * candidate.consecutivePeriods === candidate.periodsPerWeek;
  }
}
