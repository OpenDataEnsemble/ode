import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import FormplayerModal, { FormplayerModalHandle } from './FormplayerModal';
import { localeSettingsService } from '../services/LocaleSettingsService';
import { deferred } from '../services/testUtils/profileMocks';
import { FormSpec } from '../services/FormService';
import { FormService } from '../services';
import { ExtensionService } from '../services/ExtensionService';
import { replaceFormExtensionBundle } from '../services/FormExtensionSources';
import RNFS from 'react-native-fs';
import {
  appEvents,
  createFormulusMessageHandlers,
  openFormplayerFromNative,
  type FormSessionBridge,
  type Listener,
} from '../webview/FormulusMessageHandlers';
import {
  FormulusWebViewMessageManager,
  ObsoleteWebViewRequestError,
} from '../webview/FormulusWebViewHandler';
import { profileActivity } from '../profiles/ProfileActivity';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(), setItem: jest.fn() },
}));
jest.mock('../diagnostics/logger', () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn() },
  persistWebViewConsole: jest.fn(),
  webViewTag: jest.fn(),
}));
jest.mock('react-native', () => {
  const native = jest.requireActual('react-native');
  const primitives = new Set([
    'Text',
    'View',
    'TouchableOpacity',
    'Modal',
    'ActivityIndicator',
  ]);
  return new Proxy(native, {
    get(target, key) {
      return primitives.has(String(key))
        ? String(key)
        : Reflect.get(target, key);
    },
  });
});
jest.mock('../profiles/ProfileActivity', () => ({
  profileActivity: jest
    .requireActual('../services/testUtils/profileMocks')
    .createProfileActivityMock(),
}));
jest.mock('../profiles/ProfileRuntime', () => ({
  getActiveProfile: () => ({ id: 'test' }),
}));
jest.mock('../profiles/ProfilePaths', () =>
  jest
    .requireActual('../services/testUtils/profileMocks')
    .createProfilePathsMock('/test'),
);
jest.mock('../profiles/ProfileStorage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(), setItem: jest.fn() },
}));
jest.mock('../database', () => ({
  databaseService: {
    getLocalRepo: () => ({
      saveObservation: mockSave,
      updateObservation: mockUpdate,
    }),
  },
}));
jest.mock('../database/DatabaseService', () => ({
  databaseService: {
    getLocalRepo: () => ({
      saveObservation: mockSave,
      updateObservation: mockUpdate,
    }),
  },
}));
jest.mock('../services', () => ({ FormService: { getInstance: jest.fn() } }));
jest.mock('../services/FormService', () => ({
  FormService: { getInstance: jest.fn() },
}));
jest.mock('../services/ExtensionService', () => ({
  ExtensionService: {
    getInstance: () => ({
      getCustomAppExtensions: async () => ({ functions: {}, renderers: {} }),
    }),
  },
}));
jest.mock('../services/GeolocationService', () => ({
  geolocationService: {
    beginObservationSession: jest.fn(),
    endObservationSession: jest.fn(),
  },
  GeolocationService: { getInstance: () => ({}) },
}));
jest.mock('../services/SyncService', () => ({ SyncService: {} }));
jest.mock('../services/ServerConfigService', () => ({
  ServerConfigService: {},
}));
jest.mock('../services/SequenceCounterService', () => ({
  sequenceCounterService: {},
}));
jest.mock('../services/QrcodeRequestCoordinator', () => ({
  qrcodeRequestCoordinator: {},
}));
jest.mock('../api/synkronus/Auth', () => ({ getUserInfo: jest.fn() }));
jest.mock('../services/LocaleSettingsService', () => ({
  localeSettingsService: { resolveActiveLocale: async () => 'en' },
}));
jest.mock('../services/FormLocaleSettingsService', () => ({
  formLocaleSettingsService: { resolveActiveFormLocale: async () => 'default' },
}));
jest.mock('../contexts/AppThemeContext', () => ({
  useAppTheme: () => ({ themeColors: {}, resolvedMode: 'light' }),
}));
jest.mock('../contexts/ConfirmModalContext', () => ({
  useConfirmModal: () => ({ showConfirm: mockConfirm }),
}));
jest.mock('../hooks/useScreenShellStyle', () => ({
  useScreenShellStyle: () => ({}),
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@react-native-vector-icons/material-icons', () => 'Icon');
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: 'SafeAreaView',
}));
jest.mock('react-native-permissions', () => ({ PERMISSIONS: {}, RESULTS: {} }));
jest.mock('react-native-image-picker', () => ({}));
jest.mock('@react-native-documents/picker', () => ({}));
jest.mock('react-native-webview', () => ({}));
jest.mock('react-native-fs', () => ({
  exists: jest.fn(async () => false),
  readDir: jest.fn(async () => []),
  readFile: jest.fn(async () => ''),
  mkdir: jest.fn(),
  MainBundlePath: '/app',
  DocumentDirectoryPath: '/docs',
}));
jest.mock('./CustomAppWebView', () => {
  const react = jest.requireActual<typeof import('react')>('react');
  return {
    __esModule: true,
    default: react.forwardRef(
      (
        props: {
          timingOperationId: string;
          formSession: FormSessionBridge;
          onDraftFlushed: (id: string, error?: string) => void;
        },
        ref,
      ) => {
        react.useImperativeHandle(ref, () => ({
          sendFormInit: mockInit,
          injectJavaScript: mockInject,
        }));
        react.useLayoutEffect(() => {
          mockViews.set(props.timingOperationId, props);
          return () => {
            mockViews.delete(props.timingOperationId);
          };
        }, [props]);
        return null;
      },
    ),
  };
});

const mockSave = jest.fn(async () => 'new-id');
const mockUpdate = jest.fn(async () => true);
const mockConfirm = jest.fn();
const mockInit = jest.fn(async () => {});
const mockInject = jest.fn<void, [string]>();
const mockViews = new Map<
  string,
  {
    formSession: FormSessionBridge;
    onDraftFlushed: (id: string, error?: string) => void;
  }
>();
const openingSpec: FormSpec = {
  id: 'person',
  name: 'Person',
  description: '',
  schemaVersion: '2',
  schema: { type: 'object' },
  uiSchema: {},
};
const formData = { formType: 'person', finalData: { name: 'New' } };

function handlersFor(id: string) {
  return createFormulusMessageHandlers(mockViews.get(id)!.formSession);
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(FormService.getInstance).mockResolvedValue({
    getFormSpecById: () => openingSpec,
  } as never);
});

test.each([false, true])(
  'real modal -> bridge -> attachment persistence captures opening version (edit=%s)',
  async edit => {
    const ref = React.createRef<FormplayerModalHandle>();
    const screen = await render(
      <FormplayerModal
        visible
        operationId="opening"
        ref={ref}
        onClose={jest.fn()}
      />,
    );
    const spec: FormSpec = {
      id: 'person',
      name: 'Person',
      description: '',
      schemaVersion: '2',
      schema: { type: 'object' },
      uiSchema: {},
    };
    jest.mocked(FormService.getInstance).mockResolvedValue({
      getFormSpecById: () => spec,
    } as never);
    await act(async () => {
      await ref.current!.initializeForm(
        spec.id,
        null,
        edit ? 'existing' : null,
        null,
      );
    });
    expect(mockInit).toHaveBeenCalledWith(
      expect.objectContaining({ formType: 'person', operationId: 'opening' }),
    );
    // Mutating the available spec must not change the opened session's snapshot.
    spec.schemaVersion = '3';
    await act(async () => {
      const handlers = handlersFor('opening');
      if (edit)
        await handlers.onUpdateObservation({
          formType: 'person',
          observationId: 'existing',
          finalData: { name: 'Edited' },
        });
      else
        await handlers.onSubmitObservation({
          formType: 'person',
          finalData: { name: 'New' },
          formVersion: 'untrusted',
        } as never);
    });
    if (edit) {
      expect(mockUpdate).toHaveBeenCalledWith({
        observationId: 'existing',
        data: { name: 'Edited' },
      });
      expect(mockSave).not.toHaveBeenCalled();
    } else {
      expect(mockSave).toHaveBeenCalledWith({
        formType: 'person',
        formVersion: '2',
        data: { name: 'New' },
      });
      expect(mockUpdate).not.toHaveBeenCalled();
    }
    await screen.unmount();
  },
);

test('retries the complete modal payload when the installed bundle changes', async () => {
  const firstRead = deferred<void>();
  const resume = deferred<{
    definitions: Record<string, never>;
    functions: Record<string, never>;
    renderers: Record<string, never>;
  }>();
  const latestSpec = {
    ...openingSpec,
    schemaVersion: '3',
    schema: {
      type: 'object',
      title: 'New schema',
      properties: { value: { type: 'string', format: 'sample' } },
    },
    uiSchema: { options: { customValidators: [{ name: 'sample' }] } },
  };
  let spec = openingSpec;
  jest.mocked(FormService.getInstance).mockResolvedValue({
    getFormSpecById: () => spec,
  } as never);
  const extensionService = {
    getCustomAppExtensions: jest
      .fn(async () => ({ definitions: {}, functions: {}, renderers: {} }))
      .mockImplementationOnce(() => {
        firstRead.resolve();
        return resume.promise;
      }),
  };
  const service = jest
    .spyOn(ExtensionService, 'getInstance')
    .mockReturnValue(extensionService as never);
  jest
    .mocked(RNFS.exists)
    .mockImplementation(
      async path =>
        String(path).includes('/question_types') ||
        String(path).includes('/validators'),
    );
  jest.mocked(RNFS.readDir).mockImplementation(
    async path =>
      [
        {
          name: 'sample',
          path: `${path}/sample`,
          isDirectory: () => true,
        },
      ] as never,
  );
  jest
    .mocked(RNFS.readFile)
    .mockImplementation(async path =>
      String(path).includes('/validators/') ? 'new validator' : 'new renderer',
    );
  try {
    const ref = React.createRef<FormplayerModalHandle>();
    await render(
      <FormplayerModal
        visible
        operationId="bundle-race"
        ref={ref}
        onClose={jest.fn()}
      />,
    );
    await act(async () => {
      const opening = ref.current!.initializeForm(
        openingSpec.id,
        null,
        null,
        null,
        true,
      );
      await firstRead.promise;
      await replaceFormExtensionBundle(async () => {
        spec = latestSpec;
      });
      resume.resolve({ definitions: {}, functions: {}, renderers: {} });
      await opening;
    });
    expect(mockInit).toHaveBeenCalledTimes(1);
    expect(mockInit).toHaveBeenCalledWith(
      expect.objectContaining({
        formSchema: latestSpec.schema,
        uiSchema: latestSpec.uiSchema,
        customQuestionTypes: {
          custom_types: { sample: { source: 'new renderer' } },
          validators: { sample: { source: 'new validator' } },
        },
      }),
    );
    expect(extensionService.getCustomAppExtensions).toHaveBeenCalledTimes(2);
  } finally {
    service.mockRestore();
    jest.mocked(RNFS.exists).mockImplementation(async () => false);
    jest.mocked(RNFS.readDir).mockImplementation(async () => []);
    jest.mocked(RNFS.readFile).mockImplementation(async () => '');
  }
});

test('a retired modal cannot dispatch form init after asynchronous preparation', async () => {
  const locale = deferred<'en'>();
  const resolveLocale = jest
    .spyOn(localeSettingsService, 'resolveActiveLocale')
    .mockImplementationOnce(() => locale.promise);
  const ref = React.createRef<FormplayerModalHandle>();
  await render(
    <FormplayerModal
      visible
      operationId="retired"
      ref={ref}
      onClose={jest.fn()}
    />,
  );
  let live = true;
  const spec: FormSpec = {
    id: 'person',
    name: 'Person',
    description: '',
    schemaVersion: '2',
    schema: { type: 'object' },
    uiSchema: {},
  };
  try {
    await act(async () => {
      const result = ref.current!.initializeForm(
        spec.id,
        null,
        null,
        null,
        false,
        false,
        false,
        () => live,
      );
      expect(resolveLocale).toHaveBeenCalledTimes(1);
      live = false;
      locale.resolve('en');
      await result;
    });
    expect(mockInit).not.toHaveBeenCalled();
    expect(mockConfirm).not.toHaveBeenCalled();
  } finally {
    resolveLocale.mockRestore();
  }
});

test('same-form parent cannot submit while covered, and a retired child cannot route into it', async () => {
  const parentRef = React.createRef<FormplayerModalHandle>();
  const parent = (isActive: boolean) => (
    <FormplayerModal
      visible
      isActive={isActive}
      operationId="parent"
      ref={parentRef}
      onClose={jest.fn()}
    />
  );
  const screen = await render(parent(true));
  await act(async () =>
    parentRef.current!.initializeForm(openingSpec.id, null, null, null),
  );
  const parentHandlers = handlersFor('parent');
  await screen.rerender(parent(false));
  const childRef = React.createRef<FormplayerModalHandle>();
  const child = await render(
    <FormplayerModal
      visible
      operationId="child"
      ref={childRef}
      onClose={jest.fn()}
    />,
  );
  await act(async () =>
    childRef.current!.initializeForm(openingSpec.id, null, null, null, true),
  );
  const childHandlers = handlersFor('child');
  await expect(parentHandlers.onSubmitObservation(formData)).rejects.toThrow(
    'no active form session',
  );
  await expect(
    createFormulusMessageHandlers().onSubmitObservation(formData),
  ).rejects.toThrow('no active form session');
  expect(mockSave).not.toHaveBeenCalled();
  expect(mockUpdate).not.toHaveBeenCalled();
  await child.unmount();
  await screen.rerender(parent(true));
  await expect(childHandlers.onSubmitObservation(formData)).rejects.toThrow(
    'no active form session',
  );
  await expect(
    parentHandlers.onUpdateObservation({ ...formData, observationId: 'other' }),
  ).rejects.toThrow('does not match');
  await expect(
    parentHandlers.onSubmitObservation({ ...formData, formType: 'other' }),
  ).rejects.toThrow('does not match');
  expect(mockSave).not.toHaveBeenCalled();
  expect(mockUpdate).not.toHaveBeenCalled();
  await act(async () => {
    await expect(parentHandlers.onSubmitObservation(formData)).resolves.toBe(
      'new-id',
    );
  });
  expect(mockSave).toHaveBeenCalledTimes(1);
});

test('an edit cannot update a different observation', async () => {
  const ref = React.createRef<FormplayerModalHandle>();
  await render(
    <FormplayerModal
      visible
      operationId="edit"
      ref={ref}
      onClose={jest.fn()}
    />,
  );
  await act(async () =>
    ref.current!.initializeForm(openingSpec.id, null, 'own-row', null),
  );
  await expect(
    handlersFor('edit').onUpdateObservation({
      ...formData,
      observationId: 'other-row',
    }),
  ).rejects.toThrow('does not match');
  expect(mockUpdate).not.toHaveBeenCalled();
  expect(mockSave).not.toHaveBeenCalled();
});

test.each(['delivered', 'throws', 'detached'] as const)(
  'a nested child closes and releases its caller when the reply is %s',
  async delivery => {
    let id = '';
    const listener: Listener = payload => {
      id = (payload as { operationId: string }).operationId;
    };
    appEvents.addListener('openFormplayerRequested', listener);
    try {
      const caller = openFormplayerFromNative('person');
      const receiveResult = jest.fn();
      void caller.then(receiveResult);
      const ref = React.createRef<FormplayerModalHandle>();
      const events: string[] = [];
      const injectJavaScript = jest.fn(() => {
        events.push('reply');
        if (delivery === 'throws') throw new Error('child WebView unavailable');
      });
      const target = {
        current: { injectJavaScript } as {
          injectJavaScript: typeof injectJavaScript;
        } | null,
      };
      const onClose = jest.fn(() => events.push('close'));
      await render(
        <FormplayerModal
          visible
          operationId={id}
          ref={ref}
          onClose={onClose}
        />,
      );
      await act(async () =>
        ref.current!.initializeForm(
          openingSpec.id,
          null,
          null,
          null,
          true,
          true,
        ),
      );
      expect(profileActivity.isBusy()).toBe(true);
      const child = mockViews.get(id)!.formSession;
      const submit = jest.fn(async data => {
        const result = await child.submit(data);
        events.push('submitted');
        if (delivery === 'detached') target.current = null;
        return result;
      });
      const finishSubmission = jest.fn(child.finishSubmission);
      const manager = new FormulusWebViewMessageManager(
        target as never,
        'Formplayer',
        id,
        { ...child, submit, finishSubmission },
      );
      await act(async () => {
        manager.handleWebViewMessage({
          nativeEvent: {
            data: JSON.stringify({
              type: 'submitObservation',
              messageId: 'child',
              ...formData,
            }),
          },
        } as never);
        await expect(caller).resolves.toMatchObject({
          status: 'form_submitted',
          formData: formData.finalData,
        });
      });
      expect(events).toEqual(
        delivery === 'detached'
          ? ['submitted', 'close']
          : ['submitted', 'reply', 'close'],
      );
      if (delivery !== 'detached') {
        expect(injectJavaScript).toHaveBeenCalledWith(
          expect.stringContaining('"messageId":"child"'),
        );
      }
      expect(submit).toHaveBeenCalledTimes(1);
      expect(finishSubmission).toHaveBeenCalledTimes(1);
      expect(receiveResult).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(profileActivity.isBusy()).toBe(false);
      expect(mockSave).not.toHaveBeenCalled();
      expect(mockUpdate).not.toHaveBeenCalled();
    } finally {
      appEvents.removeListener('openFormplayerRequested', listener);
    }
  },
);

test('late flush replies and close confirmations cannot close a different session', async () => {
  const ref = React.createRef<FormplayerModalHandle>();
  const onClose = jest.fn();
  const screen = await render(
    <FormplayerModal visible operationId="old" ref={ref} onClose={onClose} />,
  );
  await act(async () =>
    ref.current!.initializeForm(openingSpec.id, null, null, null),
  );
  await fireEvent.press(screen.getByTestId('formplayer-close-button'));
  const confirm = mockConfirm.mock.calls.at(-1)![0].buttons[1].onPress;
  const oldView = mockViews.get('old')!;
  await act(async () => {
    void confirm();
  });
  const oldId = /const messageId = "([^"]+)"/.exec(
    mockInject.mock.calls.at(-1)![0],
  )![1];
  const warn = jest.spyOn(console, 'error').mockImplementation(() => {});
  try {
    await act(async () => {
      oldView.onDraftFlushed(oldId, 'failed');
    });
  } finally {
    warn.mockRestore();
  }
  const closeAnyway = mockConfirm.mock.calls.at(-1)![0].buttons[1].onPress;
  await screen.unmount();
  const nextRef = React.createRef<FormplayerModalHandle>();
  const nextClose = jest.fn();
  const next = await render(
    <FormplayerModal
      visible
      operationId="next"
      ref={nextRef}
      onClose={nextClose}
    />,
  );
  await act(async () =>
    nextRef.current!.initializeForm(openingSpec.id, null, null, null),
  );
  await fireEvent.press(next.getByTestId('formplayer-close-button'));
  await act(async () => {
    void mockConfirm.mock.calls.at(-1)![0].buttons[1].onPress();
  });
  const nextId = /const messageId = "([^"]+)"/.exec(
    mockInject.mock.calls.at(-1)![0],
  )![1];
  await act(async () => {
    closeAnyway();
    mockViews.get('next')!.onDraftFlushed(oldId);
  });
  expect(onClose).not.toHaveBeenCalled();
  expect(nextClose).not.toHaveBeenCalled();
  await act(async () => {
    mockViews.get('next')!.onDraftFlushed(nextId);
  });
  expect(nextClose).toHaveBeenCalledTimes(1);
});

test.each([
  ['retired modal', false, new Error('obsolete WebView reply')],
  [
    'replaced WebView',
    true,
    new ObsoleteWebViewRequestError('WebView request is no longer current'),
  ],
] as const)(
  'a rejected send from a %s does not display an init error',
  async (_source, keepModal, error) => {
    const send = deferred<void>();
    const started = deferred<void>();
    mockInit.mockImplementationOnce(() => {
      started.resolve();
      return send.promise;
    });
    const ref = React.createRef<FormplayerModalHandle>();
    await render(
      <FormplayerModal
        visible
        operationId="old-init"
        ref={ref}
        onClose={jest.fn()}
      />,
    );
    let live = true;
    await act(async () => {
      const work = ref.current!.initializeForm(
        openingSpec.id,
        null,
        null,
        null,
        false,
        false,
        false,
        () => live,
      );
      await started.promise;
      live = keepModal;
      send.reject(error);
      await work;
    });
    expect(mockInit).toHaveBeenCalledTimes(1);
    expect(mockConfirm).not.toHaveBeenCalled();
  },
);

test('unmounting a nested form preserves the root observation location session', async () => {
  const { geolocationService } = jest.requireMock<
    typeof import('../services/GeolocationService')
  >('../services/GeolocationService');
  const stopRootLocation = jest.fn();
  jest
    .mocked(geolocationService.beginObservationSession)
    .mockReturnValueOnce(stopRootLocation);
  const parentRef = React.createRef<FormplayerModalHandle>();
  const parent = await render(
    <FormplayerModal
      visible
      operationId="location-parent"
      ref={parentRef}
      onClose={jest.fn()}
    />,
  );
  await act(async () =>
    parentRef.current!.initializeForm(openingSpec.id, null, null, null),
  );

  const childRef = React.createRef<FormplayerModalHandle>();
  const child = await render(
    <FormplayerModal
      visible
      operationId="location-child"
      ref={childRef}
      onClose={jest.fn()}
    />,
  );
  await act(async () =>
    childRef.current!.initializeForm(openingSpec.id, null, null, null, true),
  );
  await child.unmount();
  expect(geolocationService.beginObservationSession).toHaveBeenCalledTimes(1);
  expect(geolocationService.endObservationSession).not.toHaveBeenCalled();
  expect(stopRootLocation).not.toHaveBeenCalled();
  await parent.unmount();
  expect(stopRootLocation).toHaveBeenCalledTimes(1);
});
