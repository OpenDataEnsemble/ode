jest.mock('../../profiles/ProfileActivity', () => ({
  profileActivity:
    require('../../services/testUtils/profileMocks').createProfileActivityMock(),
}));
jest.mock('../../profiles/ProfileStorage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => '12') },
}));
jest.mock('../../profiles/ProfilePaths', () =>
  require('../../services/testUtils/profileMocks').createProfilePathsMock(
    '/documents/profiles/b',
    '/cache/profiles/b',
  ),
);
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => 'dark') },
}));
jest.mock('../../services/GeolocationService', () => ({
  GeolocationService: {
    getInstance: () => ({
      startAppLocationWatch: mockStartWatch,
      stopAppLocationWatch: mockStopWatch,
    }),
  },
}));
jest.mock('../../services/SequenceCounterService', () => ({
  sequenceCounterService: { allocate: jest.fn() },
}));
jest.mock('../../services/QrcodeRequestCoordinator', () => ({
  qrcodeRequestCoordinator: { request: jest.fn(), settle: jest.fn() },
}));
jest.mock('../../services/FormService', () => ({
  FormService: { getInstance: jest.fn() },
}));
jest.mock('../../services/SyncService', () => ({
  SyncService: { getInstance: jest.fn() },
}));
jest.mock('../../services/ServerConfigService', () => ({
  ServerConfigService: { getInstance: jest.fn() },
}));
jest.mock('../../api/synkronus/Auth', () => ({ getUserInfo: jest.fn() }));
jest.mock('../../services/attachmentStorage', () => ({
  persistObservationWithAttachments: jest.fn(),
}));
jest.mock('../../database/DatabaseService', () => ({
  databaseService: { getLocalRepo: jest.fn() },
}));
jest.mock('../../diagnostics/logger', () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn() },
  persistWebViewConsole: jest.fn(),
  webViewTag: jest.fn(),
}));
jest.mock('react-native-permissions', () => ({
  check: jest.fn(),
  request: jest.fn(),
  PERMISSIONS: {
    IOS: { CAMERA: 'camera', MICROPHONE: 'mic' },
    ANDROID: { RECORD_AUDIO: 'mic' },
  },
  RESULTS: { GRANTED: 'granted', DENIED: 'denied' },
}));
jest.mock('react-native-image-picker', () => ({
  launchCamera: jest.fn(),
  launchImageLibrary: jest.fn(),
}));
jest.mock('@react-native-documents/picker', () => ({
  pick: jest.fn(),
  types: {},
  isErrorWithCode: () => false,
  errorCodes: {},
}));
jest.mock('react-native-webview', () => ({}));
jest.mock('react-native-fs', () => ({
  __esModule: true,
  default: {
    unlink: jest.fn(async () => {}),
    mkdir: jest.fn(async () => {}),
    writeFile: jest.fn(async () => {}),
    stat: jest.fn(async () => ({ size: 10 })),
  },
}));

const mockWatchCleanup = jest.fn();
const mockStartWatch = jest.fn(() => mockWatchCleanup);
const mockStopWatch = jest.fn();
import {
  createFormulusMessageHandlers,
  disposeFormulusMessageHandlers,
  appEvents,
  openFormplayerFromNative,
  resolveFormOperation,
  rejectFormOperation,
  type Listener,
} from '../FormulusMessageHandlers';
import { FormulusWebViewMessageManager } from '../FormulusWebViewHandler';
import { formOpeningTraces } from '../../diagnostics/FormOpeningTrace';
import { logger } from '../../diagnostics/logger';
import { FormplayerOpenings } from '../../services/FormplayerOpenings';
import { deferred } from '../../services/testUtils/profileMocks';
import { trackProfileHandlers } from '../profileBridgeActivity';
import ProfileStorage from '../../profiles/ProfileStorage';
import GlobalStorage from '@react-native-async-storage/async-storage';
import RNFS from 'react-native-fs';
import { Alert } from 'react-native';
import * as ImagePicker from 'react-native-image-picker';
const { profileActivity } = require('../../profiles/ProfileActivity');

beforeEach(() => {
  jest.clearAllMocks();
  profileActivity.unblock();
});

test('all factory handlers reject before doing work after a transition starts', async () => {
  const handlers = createFormulusMessageHandlers();
  profileActivity.block();
  for (const handler of Object.values(handlers)) {
    await expect((handler as () => Promise<unknown>)()).rejects.toThrow(
      'Profile transition',
    );
  }
  expect(ProfileStorage.getItem).not.toHaveBeenCalled();
});

test('generic wrapper preserves arguments, return values and full async lifetime', async () => {
  const work = deferred<number>();
  const original = jest.fn((_a: string, _b: number) => work.promise);
  const handlers = trackProfileHandlers({ example: original });
  const result = handlers.example('value', 2);
  expect(original).toHaveBeenCalledWith('value', 2);
  expect(profileActivity.isBusy()).toBe(true);
  work.resolve(7);
  await expect(result).resolves.toBe(7);
  expect(profileActivity.isBusy()).toBe(false);
});

test('native forms are tracked from pending launch through actual dismissal, with no timeout cancellation', async () => {
  jest.useFakeTimers();
  let operationId = '';
  const listener: Listener = payload => {
    operationId = (payload as { operationId: string }).operationId;
  };
  appEvents.addListener('openFormplayerRequested', listener);
  const form = openFormplayerFromNative('person');
  expect(operationId).not.toBe('');
  expect(profileActivity.isBusy()).toBe(true);
  jest.advanceTimersByTime(9 * 60 * 60 * 1000);
  expect(() => profileActivity.block()).toThrow('Wait for profile jobs');
  rejectFormOperation(operationId, new Error('dismissed'));
  await expect(form).rejects.toThrow('dismissed');
  expect(profileActivity.isBusy()).toBe(false);
  appEvents.removeListener('openFormplayerRequested', listener);
  jest.useRealTimers();
});

test('bridge form completion releases its tracked session', async () => {
  let operationId = '';
  const listener: Listener = payload => {
    operationId = (payload as { operationId: string }).operationId;
  };
  appEvents.addListener('openFormplayerRequested', listener);
  const form = createFormulusMessageHandlers().onOpenFormplayer({
    formType: 'person',
    params: {},
    savedData: {},
  });
  expect(profileActivity.isBusy()).toBe(true);
  const result = { status: 'cancelled' } as never;
  resolveFormOperation(operationId, result);
  await expect(form).resolves.toBe(result);
  expect(profileActivity.isBusy()).toBe(false);
  appEvents.removeListener('openFormplayerRequested', listener);
});

test('opening failures and close settle only their caller and finish the trace once', async () => {
  const openings = new FormplayerOpenings(resolveFormOperation);
  const mounted = deferred<string>();
  const lookup = deferred<{ id: string }[]>();
  let firstId = '';
  const listener: Listener = payload => {
    const { operationId, formType } = payload as {
      operationId: string;
      formType: string;
    };
    const first = !firstId;
    if (first) firstId = operationId;
    void openings.open(operationId, formType, {
      loadSpecs: () =>
        first ? lookup.promise : Promise.resolve([{ id: formType }]),
      mount: () => mounted.resolve(operationId),
      getInitializer: () => undefined,
      showFailure: jest.fn(),
    });
  };
  appEvents.addListener('openFormplayerRequested', listener);
  try {
    const first = openFormplayerFromNative('person');
    const second = openFormplayerFromNative('person');
    const secondId = await mounted.promise;
    lookup.resolve([{ id: 'other' }]);
    await expect(first).resolves.toMatchObject({
      status: 'error',
      formType: 'person',
    });
    expect(profileActivity.isBusy()).toBe(true);
    openings.close(secondId);
    openings.close(secondId);
    resolveFormOperation(firstId, { status: 'cancelled', formType: 'person' });
    await expect(second).resolves.toMatchObject({
      status: 'cancelled',
      formType: 'person',
    });
    expect(profileActivity.isBusy()).toBe(false);
    expect(
      jest
        .mocked(logger.info)
        .mock.calls.filter(([tag]) => tag === 'form-opening'),
    ).toEqual([
      ['form-opening', expect.stringMatching(/session=(\d+) .*outcome=failed/)],
      [
        'form-opening',
        expect.stringMatching(/session=(\d+) .*outcome=cancelled/),
      ],
    ]);
    const traceMessages = jest
      .mocked(logger.info)
      .mock.calls.filter(([tag]) => tag === 'form-opening')
      .map(([, message]) => message.split(' ')[0]);
    expect(new Set(traceMessages).size).toBe(2);
  } finally {
    openings.dispose();
    appEvents.removeListener('openFormplayerRequested', listener);
  }
});

test('early close releases the caller while actual lookup work still blocks profile switching', async () => {
  const openings = new FormplayerOpenings(resolveFormOperation);
  const lookup = deferred<{ id: string }[]>();
  let operationId = '';
  let opening: Promise<void> | undefined;
  const mount = jest.fn();
  const listener: Listener = payload => {
    operationId = (payload as { operationId: string }).operationId;
    opening = openings.open(operationId, 'person', {
      loadSpecs: () =>
        profileActivity.run('Initialize forms', () => lookup.promise),
      mount,
      getInitializer: () => undefined,
      showFailure: jest.fn(),
    });
  };
  appEvents.addListener('openFormplayerRequested', listener);
  try {
    const caller = openFormplayerFromNative('person');
    expect(openings.close(operationId)).toBe(true);
    await expect(caller).resolves.toMatchObject({ status: 'cancelled' });
    expect(profileActivity.isBusy()).toBe(true);
    lookup.resolve([{ id: 'person' }]);
    await opening;
    expect(profileActivity.isBusy()).toBe(false);
    expect(mount).not.toHaveBeenCalled();
  } finally {
    openings.dispose();
    appEvents.removeListener('openFormplayerRequested', listener);
  }
});

test('revision count is profile-owned while theme remains global', async () => {
  const handlers = createFormulusMessageHandlers();
  expect(await handlers.onGetCurrentDataRevisionCount()).toBe(12);
  expect(ProfileStorage.getItem).toHaveBeenCalledWith('@last_seen_version');
  expect(await handlers.onGetThemeMode()).toBe('dark');
  expect(GlobalStorage.getItem).toHaveBeenCalledWith('formulus-theme-mode');
});

test('signature IO stays in the profile and remains busy until file persistence finishes', async () => {
  const written = deferred<void>();
  const writing = deferred<void>();
  jest.mocked(RNFS.writeFile).mockImplementationOnce(() => {
    writing.resolve();
    return written.promise;
  });
  let onResult!: (result: unknown) => Promise<void>;
  const listener: Listener = payload => {
    onResult = (payload as { onResult: typeof onResult }).onResult;
  };
  appEvents.addListener('openSignatureCapture', listener);
  const capture =
    createFormulusMessageHandlers().onRequestSignature('signature');
  const callback = onResult({ status: 'success', data: { base64: 'image' } });
  await writing.promise;
  expect(RNFS.writeFile).toHaveBeenCalledWith(
    expect.stringMatching(/^\/documents\/profiles\/b\/signatures\//),
    'image',
    'base64',
  );
  expect(() => profileActivity.block()).toThrow('Wait for profile jobs');
  written.resolve();
  await callback;
  await expect(capture).resolves.toMatchObject({ status: 'success' });
  expect(profileActivity.isBusy()).toBe(false);
  profileActivity.block();
  await onResult({ status: 'success', data: { base64: 'late' } });
  expect(RNFS.writeFile).toHaveBeenCalledTimes(1);
  appEvents.removeListener('openSignatureCapture', listener);
});

test('image selection tracks the native picker promise even after its callback returns', async () => {
  const native = deferred<ImagePicker.ImagePickerResponse>();
  let chooseGallery!: () => void;
  const alert = jest
    .spyOn(Alert, 'alert')
    .mockImplementation((_title, _message, buttons) => {
      chooseGallery = buttons![1].onPress!;
    });
  jest
    .mocked(ImagePicker.launchImageLibrary)
    .mockImplementationOnce((_options, callback) => {
      callback?.({ didCancel: true });
      return native.promise;
    });
  const capture = createFormulusMessageHandlers().onRequestCamera('photo');
  chooseGallery();
  await expect(capture).resolves.toMatchObject({ status: 'cancelled' });
  expect(profileActivity.isBusy()).toBe(true);
  native.resolve({ didCancel: true });
  await native.promise;
  // Let the nested activity finally block run.
  await Promise.resolve();
  await Promise.resolve();
  expect(profileActivity.isBusy()).toBe(false);
  alert.mockRestore();
});

test('watch cleanup runs on handler disposal, listener teardown, and gated native updates', async () => {
  const handlers = createFormulusMessageHandlers();
  await handlers.onWatchLocation('field');
  disposeFormulusMessageHandlers(handlers);
  expect(mockWatchCleanup).toHaveBeenCalledTimes(1);
  const listener = jest.fn();
  appEvents.addListener('locationWatchUpdate', listener);
  profileActivity.block();
  appEvents.emit('locationWatchUpdate', {});
  expect(listener).not.toHaveBeenCalled();
  expect(mockStopWatch).toHaveBeenCalled();
  appEvents.removeListener('locationWatchUpdate', listener);
  expect(mockStopWatch).toHaveBeenCalledTimes(2);
});

test('manager reset rejects queued sends and clears delayed ready callbacks', async () => {
  jest.useFakeTimers();
  const ref = { current: { injectJavaScript: jest.fn() } };
  const manager = new FormulusWebViewMessageManager(ref as never);
  const queued = manager.send('onFormInit');
  manager.handleWebViewMessage({
    nativeEvent: { data: JSON.stringify({ type: 'onFormulusReady' }) },
  } as never);
  manager.reset();
  await expect(queued).rejects.toThrow('reset');
  jest.runAllTimers();
  expect(ref.current.injectJavaScript).not.toHaveBeenCalled();
  jest.useRealTimers();
});

test.each(['fallback', 'explicit'] as const)(
  'records %s readiness that enabled dispatch independently of the timer',
  async source => {
    jest.useFakeTimers();
    const ref = { current: { injectJavaScript: jest.fn() } };
    const manager = new FormulusWebViewMessageManager(
      ref as never,
      'Formplayer',
      'opening',
    );
    const receive = (message: object) =>
      manager.handleWebViewMessage({
        nativeEvent: { data: JSON.stringify(message) },
      } as never);
    const requestId = (attempt: number) =>
      /requestId: '([^']+)'/.exec(
        ref.current.injectJavaScript.mock.calls[attempt][0],
      )?.[1];

    try {
      formOpeningTraces.start('opening', false);
      const init = manager.send('onFormInit', { operationId: 'opening' });
      expect(ref.current.injectJavaScript).not.toHaveBeenCalled();
      receive({ type: 'onFormulusReady' });
      if (source === 'explicit')
        receive({ type: 'formplayerReadyToReceiveInit' });
      jest.advanceTimersByTime(1200);
      if (source === 'fallback') {
        expect(ref.current.injectJavaScript).not.toHaveBeenCalled();
        jest.advanceTimersByTime(8800);
      }
      receive({
        type: 'response',
        requestId: requestId(0),
        error: 'Callback onFormInit not found',
      });
      receive({ type: 'formplayerReadyToReceiveInit' });
      receive({
        type: 'response',
        requestId: requestId(1),
        result: { status: 'ok' },
      });
      await expect(init).resolves.toEqual({ status: 'ok' });
      receive({
        type: '__odeFormOpening',
        operationId: 'opening',
        stage: 'initialized',
      });
      receive({
        type: '__odeFormOpening',
        operationId: 'another-opening',
        stage: 'render',
      });
      expect(logger.info).not.toHaveBeenCalledWith(
        'form-opening',
        expect.any(String),
      );
      receive({
        type: '__odeFormOpening',
        operationId: 'opening',
        stage: 'render',
      });
      expect(logger.info).toHaveBeenCalledWith(
        'form-opening',
        expect.stringContaining(`dispatchReadiness=${source}`),
      );
      expect(logger.info).toHaveBeenCalledWith(
        'form-opening',
        source === 'explicit'
          ? expect.not.stringContaining('fallbackTimerFires=1')
          : expect.stringMatching(/fallbackTimerFires=1/),
      );
      expect(logger.info).toHaveBeenCalledWith(
        'form-opening',
        expect.stringContaining('retries=1'),
      );
    } finally {
      manager.reset();
      jest.useRealTimers();
    }
  },
);

describe('headless host-resolved form version', () => {
  const { FormService } = require('../../services/FormService');
  const { databaseService } = require('../../database/DatabaseService');
  const {
    persistObservationWithAttachments,
  } = require('../../services/attachmentStorage');

  test.each([
    [{ schemaVersion: '4.2' }, '4.2'],
    [undefined, '1.0'],
  ])('resolves create version from host spec %p', async (spec, expected) => {
    const getFormSpecById = jest.fn(() => spec);
    FormService.getInstance.mockResolvedValue({ getFormSpecById });
    databaseService.getLocalRepo.mockReturnValue({
      saveObservation: jest.fn(),
      updateObservation: jest.fn(),
    });
    await createFormulusMessageHandlers().onPersistObservation({
      input: { formType: 'person', finalData: {}, formVersion: 'untrusted' },
    } as never);
    expect(getFormSpecById).toHaveBeenCalledWith('person');
    expect(persistObservationWithAttachments).toHaveBeenCalledWith(
      expect.objectContaining({ formVersion: expected }),
      expect.anything(),
    );
  });

  test('updates skip version resolution and ignore incoming version', async () => {
    databaseService.getLocalRepo.mockReturnValue({
      saveObservation: jest.fn(),
      updateObservation: jest.fn(),
    });
    await createFormulusMessageHandlers().onPersistObservation({
      input: {
        formType: 'person',
        observationId: 'existing',
        finalData: {},
        formVersion: 'untrusted',
      },
    } as never);
    expect(FormService.getInstance).not.toHaveBeenCalled();
    expect(persistObservationWithAttachments).toHaveBeenCalledWith(
      expect.objectContaining({
        observationId: 'existing',
        formVersion: undefined,
      }),
      expect.anything(),
    );
  });
});

test.each(['reset', 'replace', 'retire'] as const)(
  '%s suppresses a deferred native reply without releasing real profile work early',
  async change => {
    const work = deferred();
    const original = { injectJavaScript: jest.fn() };
    const successor = { injectJavaScript: jest.fn() };
    const ref = { current: original };
    let live = true;
    const manager = new FormulusWebViewMessageManager(
      ref as never,
      'Formplayer',
      'owner',
      {
        isLive: () => live,
        submit: jest.fn(),
        finishSubmission: jest.fn(),
      },
    );
    const { FormService } = require('../../services/FormService');
    FormService.getInstance.mockReturnValueOnce(work.promise);
    manager.handleWebViewMessage({
      nativeEvent: {
        data: JSON.stringify({
          type: 'getAvailableForms',
          messageId: 'old',
        }),
      },
    } as never);
    expect(FormService.getInstance).toHaveBeenCalledTimes(1);
    expect(profileActivity.isBusy()).toBe(true);
    if (change === 'reset') manager.reset();
    if (change === 'replace') ref.current = successor;
    if (change === 'retire') live = false;
    expect(profileActivity.isBusy()).toBe(true);
    work.resolve({ getFormSpecs: () => [] });
    // Drain the handler and its profile wrapper.
    await new Promise<void>(resolve => setImmediate(resolve));
    expect(profileActivity.isBusy()).toBe(false);
    expect(original.injectJavaScript).not.toHaveBeenCalled();
    expect(successor.injectJavaScript).not.toHaveBeenCalled();
  },
);

test('a live parent manager delivers its child result without checking active submission state', async () => {
  const ref = { current: { injectJavaScript: jest.fn() } };
  const submit = jest.fn();
  const manager = new FormulusWebViewMessageManager(
    ref as never,
    'Formplayer',
    'parent',
    {
      isLive: () => true,
      submit,
      finishSubmission: jest.fn(),
    },
  );
  let childId = '';
  const listener: Listener = payload => {
    childId = (payload as { operationId: string }).operationId;
  };
  appEvents.addListener('openFormplayerRequested', listener);
  try {
    manager.handleWebViewMessage({
      nativeEvent: {
        data: JSON.stringify({
          type: 'openFormplayer',
          messageId: 'parent-call',
          formType: 'child',
        }),
      },
    } as never);
    expect(childId).not.toBe('');
    resolveFormOperation(childId, {
      status: 'form_submitted',
      formType: 'child',
      formData: { embedded: true },
    });
    await new Promise<void>(resolve => setImmediate(resolve));
    expect(ref.current.injectJavaScript).toHaveBeenCalledWith(
      expect.stringContaining('"formData":{"embedded":true}'),
    );
    expect(submit).not.toHaveBeenCalled();
  } finally {
    appEvents.removeListener('openFormplayerRequested', listener);
  }
});

jest.mock('react-native-nitro-sound', () => ({
  default: { startRecorder: jest.fn(), stopRecorder: jest.fn() },
}));
test('microphone denial never starts capture and a failed start releases resources before retry', async () => {
  const { check, request } = require('react-native-permissions');
  const sound = require('react-native-nitro-sound').default;
  const h = createFormulusMessageHandlers();
  check.mockResolvedValue('denied');
  request.mockResolvedValue('blocked');
  expect(await h.onRequestAudio('asset')).toMatchObject({ status: 'error' });
  expect(request).toHaveBeenCalledWith('mic');
  expect(sound.startRecorder).not.toHaveBeenCalled();
  check.mockResolvedValue('granted');
  sound.startRecorder.mockRejectedValueOnce(
    new Error('setAudioSource failed at android.media.MediaRecorder'),
  );
  const result = await h.onRequestAudio('asset');
  expect(result).toMatchObject({ status: 'error' });
  expect(JSON.stringify(result)).not.toContain('android.media');
  expect(sound.stopRecorder).toHaveBeenCalledTimes(1);
  expect(RNFS.unlink).toHaveBeenCalledTimes(1);
  jest.useFakeTimers();
  try {
    const retry = h.onRequestAudio('asset');
    await jest.advanceTimersByTimeAsync(3010);
    expect(await retry).toMatchObject({ status: 'success' });
  } finally {
    jest.useRealTimers();
    disposeFormulusMessageHandlers(h);
  }
});
