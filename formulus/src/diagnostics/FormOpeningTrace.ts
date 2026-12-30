import { logger } from './logger';

type Milestone =
  | 'spec'
  | 'modal'
  | 'native'
  | 'load'
  | 'loadError'
  | 'ready'
  | 'extensionStart'
  | 'extensions'
  | 'prepared'
  | 'queued'
  | 'dispatch'
  | 'initialized'
  | 'pickerPending'
  | 'picker'
  | 'choice'
  | 'render';

type Outcome = 'rendered' | 'failed' | 'cancelled' | 'timed_out' | 'incomplete';
type Counter = 'fallbackTimerFires' | 'retries' | 'dispatches';
export type ReadinessSource = 'explicit' | 'fallback';
type Metrics = {
  dispatchReadiness: ReadinessSource;
  draftReadMs: number;
  payloadCodeUnits: number;
  renderers: number;
  validators: number;
};

const TIMEOUT_MS = 30_000;

export class FormOpeningTraces {
  private sequence = 0;
  private readonly sessions = new Map<
    string,
    {
      sequence: number;
      nested: boolean;
      start: number;
      marks: Partial<Record<Milestone, number>>;
      counts: Partial<Record<Counter, number>>;
      metrics: Partial<Metrics>;
      timer?: ReturnType<typeof setTimeout>;
    }
  >();

  constructor(
    private readonly now = () =>
      (globalThis as { performance?: { now(): number } }).performance?.now(),
    private readonly report = (message: string) =>
      logger.info('form-opening', message),
  ) {}

  start(id: string, nested: boolean): void {
    if (this.sessions.has(id)) return;
    const start = this.now();
    if (start === undefined || !Number.isFinite(start)) return;
    this.sessions.set(id, {
      sequence: ++this.sequence,
      nested,
      start,
      marks: {},
      counts: {},
      metrics: {},
    });
    this.armTimeout(id);
  }

  private armTimeout(id: string): void {
    const session = this.sessions.get(id);
    if (!session) return;
    if (session.timer !== undefined) clearTimeout(session.timer);
    session.timer = setTimeout(() => this.finish(id, 'timed_out'), TIMEOUT_MS);
  }

  mark(id: string | null | undefined, milestone: Milestone): void {
    const session = id ? this.sessions.get(id) : undefined;
    if (!id || !session || session.marks[milestone] !== undefined) return;
    const now = this.now();
    if (now === undefined || !Number.isFinite(now) || now < session.start)
      return;
    session.marks[milestone] = Math.round(now - session.start);
    // A person can leave the picker open indefinitely. Resume the telemetry
    // deadline when they select a draft or choose to start a new form.
    if (milestone === 'picker' && session.marks.choice === undefined) {
      if (session.timer !== undefined) clearTimeout(session.timer);
      session.timer = undefined;
    } else if (milestone === 'choice') {
      this.armTimeout(id);
    } else if (milestone === 'render') {
      this.finish(id, 'rendered');
    }
  }

  count(id: string | undefined, counter: Counter): void {
    const session = id ? this.sessions.get(id) : undefined;
    if (session) session.counts[counter] = (session.counts[counter] ?? 0) + 1;
  }

  measure(id: string | null | undefined, metrics: Partial<Metrics>): void {
    const session = id ? this.sessions.get(id) : undefined;
    if (session) Object.assign(session.metrics, metrics);
  }

  receive(id: string | undefined, message: Record<string, unknown>): void {
    if (!id || message.operationId !== id) return;
    const marks = this.sessions.get(id)?.marks;
    if (!marks || marks.dispatch === undefined) return;
    switch (message.stage) {
      case 'pickerPending':
        if (marks.initialized === undefined) this.mark(id, 'pickerPending');
        break;
      case 'picker':
        if (marks.pickerPending !== undefined && marks.choice === undefined) {
          this.mark(id, 'picker');
        }
        break;
      case 'choice': {
        const { draftReadMs } = message;
        if (
          marks.pickerPending === undefined ||
          marks.choice !== undefined ||
          marks.initialized !== undefined ||
          typeof draftReadMs !== 'number' ||
          !Number.isFinite(draftReadMs) ||
          draftReadMs < 0
        )
          break;
        this.measure(id, { draftReadMs });
        this.mark(id, 'choice');
        break;
      }
      case 'initialized':
        if (marks.pickerPending === undefined || marks.choice !== undefined) {
          this.mark(id, 'initialized');
        }
        break;
      case 'render':
        if (marks.initialized !== undefined) this.mark(id, 'render');
        break;
      case 'failed':
        this.finish(id, 'failed');
        break;
    }
  }

  recordDispatch(
    id: string | undefined,
    source: ReadinessSource | undefined,
  ): void {
    const session = id ? this.sessions.get(id) : undefined;
    if (session && session.marks.dispatch === undefined && source) {
      session.metrics.dispatchReadiness = source;
    }
    this.count(id, 'dispatches');
    this.mark(id, 'dispatch');
  }

  recordLoad(id: string | undefined, succeeded: boolean): void {
    const session = id ? this.sessions.get(id) : undefined;
    if (!session || session.marks.load !== undefined) return;
    this.mark(id, succeeded ? 'load' : 'loadError');
    if (!succeeded) this.finish(id, 'failed');
  }

  finish(id: string | null | undefined, outcome: Outcome): void {
    const session = id ? this.sessions.get(id) : undefined;
    if (!id || !session) return;
    this.sessions.delete(id);
    if (session.timer !== undefined) clearTimeout(session.timer);
    const { pickerPending, picker, choice, render } = session.marks;
    const { draftReadMs } = session.metrics;
    const pickerReadiness =
      picker !== undefined
        ? 'observed'
        : choice !== undefined
          ? 'inferred'
          : undefined;
    let automaticMs: number | undefined;
    if (outcome === 'rendered' && render !== undefined) {
      if (pickerPending === undefined) automaticMs = render;
      if (
        picker !== undefined &&
        choice !== undefined &&
        draftReadMs !== undefined &&
        draftReadMs <= choice - picker &&
        choice <= render
      ) {
        automaticMs = picker + (render - choice) + draftReadMs;
      }
    }

    // Flat fields survive diagnostic text redaction and omit the form name
    // embedded in the operation ID. Sequence is local to the native JS runtime.
    const fields = {
      session: session.sequence,
      nested: session.nested,
      outcome,
      requested: 0,
      ...session.marks,
      ...session.metrics,
      ...session.counts,
      pickerReadiness,
      automaticMs,
    };
    this.report(
      Object.entries(fields)
        .filter(([, value]) => value !== undefined)
        .map(([key, value]) => `${key}=${value}`)
        .join(' '),
    );
  }
}

export const formOpeningTraces = new FormOpeningTraces();
