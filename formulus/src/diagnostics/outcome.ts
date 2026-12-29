import { logger } from './logger';
type Action = 'profile-switch' | 'audio' | 'draft-flush' | 'form-init';
export function recordOutcome(action: Action, result: unknown) {
  const status = (result as { status?: unknown } | null)?.status;
  const phase =
    status === 'cancelled'
      ? 'cancelled'
      : status === 'error'
        ? 'failed'
        : 'completed';
  try {
    void Promise.resolve(
      logger.breadcrumb(action, phase, {
        phase,
        success: phase === 'completed',
      }),
    ).catch(() => {});
  } catch {
    /* Diagnostic failures must never interrupt a transition. */
  }
}
