export type LifeErrorCode =
  | 'VALIDATION'
  | 'NOT_FOUND'
  | 'CONFLICT_REVISION'
  | 'COMMAND_MISMATCH'
  | 'ARCHIVED'
  | 'NOT_INCORPORATED'
  | 'WEEK_NOT_MONDAY'
  | 'CLOCK_INVALID'
  | 'NONEXISTENT_TIME'
  | 'AMBIGUOUS_TIME'
  | 'SLOT_EXHAUSTED'
  | 'NOT_IN_PHASE'
  | 'SCHEDULE_SHAPE'
  | 'DURATION_INVALID'
  | 'SELF_OVERLAP'
  | 'DAY_NOT_ALLOWED'
  | 'DAY_NOT_PLACEABLE'
  | 'FUTURE_WEEK'
  | 'PAST_WEEK'
  | 'NOT_PERSISTED'
  | 'METRIC_NOT_IN_PHASE'
  | 'FOUNDATION_REQUIRED'
  | 'FOUNDATION_CONFIRMED'
  | 'FOUNDATION_INSUFFICIENT'
  | 'OVERLOAD_UNACKED'
  | 'FUTURE_EXECUTION_DATE';

export type LifeErrorDetails = {
  activityId?: string;
  path?: string;
  field?: string;
  value?: unknown;
};

export class LifeError extends Error {
  constructor(
    public readonly code: LifeErrorCode,
    message: string,
    public readonly details?: LifeErrorDetails,
  ) {
    super(message);
    this.name = 'LifeError';
  }
}
