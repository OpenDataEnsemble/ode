import { FormOpeningTraces } from './FormOpeningTrace';

jest.mock('./logger', () => ({ logger: { info: jest.fn() } }));

let traces: FormOpeningTraces;
let report: ReturnType<typeof jest.fn>;

beforeEach(() => {
  jest.useFakeTimers({ now: 0 });
  report = jest.fn();
  traces = new FormOpeningTraces(() => jest.now(), report);
});

afterEach(() => jest.useRealTimers());

test('reports native elapsed milestones, preserving the first mark on retries', () => {
  traces.start('private-form-type_1', false);
  jest.advanceTimersByTime(20);
  traces.mark('private-form-type_1', 'spec');
  jest.advanceTimersByTime(200);
  traces.mark('private-form-type_1', 'dispatch');
  traces.count('private-form-type_1', 'fallbackTimerFires');
  traces.count('private-form-type_1', 'retries');
  traces.measure('private-form-type_1', { payloadCodeUnits: 123 });
  jest.advanceTimersByTime(500);
  traces.mark('private-form-type_1', 'dispatch');
  traces.receive('private-form-type_1', {
    operationId: 'private-form-type_1',
    stage: 'initialized',
  });
  expect(report).not.toHaveBeenCalled();
  jest.advanceTimersByTime(30);
  traces.receive('private-form-type_1', {
    operationId: 'private-form-type_1',
    stage: 'render',
  });
  expect(report).toHaveBeenCalledWith(
    'session=1 nested=false outcome=rendered requested=0 spec=20 dispatch=220 initialized=720 render=750 payloadCodeUnits=123 fallbackTimerFires=1 retries=1 automaticMs=750',
  );
});

test.each([0, 120])(
  'excludes picker dwell and includes %i ms of draft reading',
  draftReadMs => {
    traces.start('parent', false);
    traces.mark('parent', 'dispatch');
    jest.advanceTimersByTime(500);
    traces.receive('parent', { operationId: 'parent', stage: 'pickerPending' });
    traces.receive('parent', { operationId: 'parent', stage: 'picker' });
    jest.advanceTimersByTime(50_000);
    expect(report).not.toHaveBeenCalled();
    jest.advanceTimersByTime(draftReadMs);
    traces.receive('parent', {
      operationId: 'parent',
      stage: 'choice',
      draftReadMs,
    });
    jest.advanceTimersByTime(180);
    traces.receive('parent', { operationId: 'parent', stage: 'initialized' });
    jest.advanceTimersByTime(20);
    traces.receive('parent', { operationId: 'parent', stage: 'render' });

    expect(report).toHaveBeenCalledWith(
      `session=1 nested=false outcome=rendered requested=0 dispatch=0 pickerPending=500 picker=500 choice=${50500 + draftReadMs} initialized=${50680 + draftReadMs} render=${50700 + draftReadMs} draftReadMs=${draftReadMs} pickerReadiness=observed automaticMs=${700 + draftReadMs}`,
    );
  },
);

test('rejects cross-WebView and late acknowledgments and reports terminal outcomes once', () => {
  traces.start('parent', false);
  traces.start('child', true);
  traces.mark('parent', 'dispatch');
  traces.mark('child', 'dispatch');
  traces.receive('child', { operationId: 'child', stage: 'render' });
  traces.receive('parent', { operationId: 'child', stage: 'render' });
  traces.finish('child', 'cancelled');
  traces.receive('child', { operationId: 'child', stage: 'render' });
  traces.receive('parent', { operationId: 'parent', stage: 'failed' });
  traces.receive('parent', { operationId: 'parent', stage: 'render' });

  expect(report.mock.calls).toEqual([
    ['session=2 nested=true outcome=cancelled requested=0 dispatch=0'],
    ['session=1 nested=false outcome=failed requested=0 dispatch=0'],
  ]);
});

test('reports a telemetry timeout with partial marks when no acknowledgment arrives', () => {
  traces.start('session', false);
  traces.mark('session', 'queued');
  jest.advanceTimersByTime(30_000);
  traces.receive('session', { operationId: 'session', stage: 'render' });
  expect(report.mock.calls).toEqual([
    ['session=1 nested=false outcome=timed_out requested=0 queued=0'],
  ]);
});

test('an inferred picker has no complete automatic duration', () => {
  traces.start('early-choice', false);
  traces.mark('early-choice', 'dispatch');
  const receive = (stage: string, draftReadMs?: number) =>
    traces.receive('early-choice', {
      operationId: 'early-choice',
      stage,
      draftReadMs,
    });
  receive('pickerPending');
  jest.advanceTimersByTime(120);
  receive('choice', 100);
  receive('picker'); // Late paint cannot replace inferred readiness.
  receive('initialized');
  receive('render');
  expect(report).toHaveBeenCalledWith(
    'session=1 nested=false outcome=rendered requested=0 dispatch=0 pickerPending=0 choice=120 initialized=120 render=120 draftReadMs=100 pickerReadiness=inferred',
  );
});

test('invalid stages cannot pause or repeatedly extend the watchdog', () => {
  traces.start('invalid', false);
  traces.mark('invalid', 'dispatch');
  const receive = (stage: string, draftReadMs?: unknown) =>
    traces.receive('invalid', { operationId: 'invalid', stage, draftReadMs });
  receive('picker');
  receive('choice', 0);
  receive('pickerPending');
  receive('initialized');
  receive('choice', -1);
  receive('choice', '123');
  receive('render');
  jest.advanceTimersByTime(30_000);
  expect(report).toHaveBeenCalledWith(
    'session=1 nested=false outcome=timed_out requested=0 dispatch=0 pickerPending=0',
  );
});

test('watchdog resumes at an accepted choice and reports incomplete picker traces', () => {
  traces.start('picker', false);
  traces.mark('picker', 'dispatch');
  const receive = (stage: string, draftReadMs?: number) =>
    traces.receive('picker', { operationId: 'picker', stage, draftReadMs });
  receive('pickerPending');
  receive('picker');
  jest.advanceTimersByTime(45_000);
  expect(report).not.toHaveBeenCalled();
  receive('choice', 0);
  jest.advanceTimersByTime(29_999);
  receive('choice', 0);
  receive('picker');
  expect(report).not.toHaveBeenCalled();
  jest.advanceTimersByTime(1);
  expect(report).toHaveBeenCalledWith(
    'session=1 nested=false outcome=timed_out requested=0 dispatch=0 pickerPending=0 picker=0 choice=45000 draftReadMs=0 pickerReadiness=observed',
  );
});

test('distinguishes a WebView load error from successful load', () => {
  traces.start('failed-load', false);
  jest.advanceTimersByTime(10);
  traces.recordLoad('failed-load', false);
  traces.recordLoad('failed-load', true);
  traces.start('successful-load', false);
  jest.advanceTimersByTime(20);
  traces.recordLoad('successful-load', true);
  traces.recordLoad('successful-load', false);
  traces.finish('successful-load', 'cancelled');
  expect(report.mock.calls).toEqual([
    ['session=1 nested=false outcome=failed requested=0 loadError=10'],
    ['session=2 nested=false outcome=cancelled requested=0 load=20'],
  ]);
});

test('omits automatic latency if the local read exceeds the observed choice interval', () => {
  traces.start('compressed', false);
  traces.mark('compressed', 'dispatch');
  const receive = (stage: string, draftReadMs?: number) =>
    traces.receive('compressed', {
      operationId: 'compressed',
      stage,
      draftReadMs,
    });
  receive('pickerPending');
  jest.advanceTimersByTime(10);
  receive('picker');
  receive('choice', 20);
  receive('initialized');
  receive('render');
  expect(report).toHaveBeenCalledWith(
    'session=1 nested=false outcome=rendered requested=0 dispatch=0 pickerPending=0 picker=10 choice=10 initialized=10 render=10 draftReadMs=20 pickerReadiness=observed',
  );
});
