import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { vi } from 'vitest';
import { confirm } from '@tauri-apps/plugin-dialog';

vi.mock('@tauri-apps/plugin-dialog', async importOriginal => ({
  ...(await importOriginal<typeof import('@tauri-apps/plugin-dialog')>()),
  confirm: vi.fn(),
}));

vi.mock('@tauri-apps/api/core', () => ({
  isTauri: vi.fn(() => true),
  invoke: vi.fn(),
}));

vi.mock('./lib/bundleTauriEvents', () => ({
  ensureBundleApplyEventPipeline: vi.fn().mockResolvedValue(undefined),
  installGlobalIndexRebuildListener: vi.fn(() => () => {}),
  bundleBannerLineFromProgress: vi.fn((p: { message: string }) => p.message),
}));

import App from './App';
import { useCustodianStore } from './store/useCustodianStore';
import { tauriClient } from './lib/tauriClient';

const { defaultSettings } = vi.hoisted(() => ({
  defaultSettings: {
    activeProfileId: 'p1',
    profiles: [
      {
        id: 'p1',
        label: 'Default',
        serverUrl: '',
        username: null as string | null,
        workspacePath: '/tmp/custodian-ws',
        databasePath: '/tmp/custodian-ws/sqlite/custodian.sqlite3',
        attachmentsPath: null as string | null,
      },
    ],
    dataDirectory: '/tmp/custodian-data',
  },
}));

vi.mock('./lib/tauriClient', () => ({
  tauriClient: {
    prepareDesktop: vi
      .fn()
      .mockResolvedValue({ sandboxed: false, reconnectPath: null }),
    getSettings: vi.fn().mockResolvedValue(defaultSettings),
    setActiveProfile: vi.fn(),
    upsertProfile: vi.fn(),
    deleteProfile: vi.fn(),
    credentialSet: vi.fn(),
    credentialGet: vi
      .fn()
      .mockResolvedValue({ password: null, storageAvailable: true }),
    credentialDelete: vi.fn(),
    getWorkspace: vi.fn().mockResolvedValue(null),
    setWorkspace: vi.fn(),
    listWorkspaceItems: vi.fn().mockResolvedValue([]),
    listObservations: vi.fn().mockResolvedValue([]),
    listObservationsPage: vi.fn().mockResolvedValue({ rows: [], total: 0 }),
    listDirtyObservations: vi.fn().mockResolvedValue([]),
    listFormTypes: vi.fn().mockResolvedValue([]),
    getSyncState: vi.fn().mockResolvedValue({
      repositoryGeneration: 0,
      observationSyncVersion: 0,
      lastAttachmentVersion: 0,
    }),
    setSyncState: vi.fn(),
    archiveWorkspaceForRepositoryGeneration: vi.fn(),
    writeWorkspaceAttachment: vi.fn(),
    copyWorkspaceAttachmentFromPath: vi.fn(),
    expandImportStagingPaths: vi.fn().mockResolvedValue([]),
    parseImportObservationJsonPaths: vi.fn().mockResolvedValue([]),
    parseAndValidateImportJsonPaths: vi.fn().mockResolvedValue({
      files: [],
      issues: [],
      observationCount: 0,
      formTypeCount: 0,
      referencedAttachmentNames: [],
      missingAttachmentNames: [],
      orphanAttachmentNames: [],
    }),
    scanImportJsonSyncAppearance: vi.fn().mockResolvedValue({
      fileCount: 0,
      observationCount: 0,
      apparentlySyncedCount: 0,
      unsyncedCount: 0,
      parseErrorCount: 0,
      unsyncedPaths: [],
    }),
    readHostTextFile: vi.fn().mockResolvedValue('{}'),
    readHostTextFilesBatch: vi.fn().mockImplementation((paths: string[]) =>
      Promise.resolve(
        paths.map(p => ({
          path: p,
          text: '{}',
        })),
      ),
    ),
    uploadOutboundAttachments: vi.fn().mockResolvedValue({
      uploaded: 0,
      skippedConflicts: 0,
      skippedMissing: 0,
      failed: 0,
      errorSummary: null,
    }),
    checkWorkspaceAttachmentPresence: vi.fn().mockResolvedValue([]),
    writeWorkspaceFile: vi
      .fn()
      .mockResolvedValue('/tmp/custodian-ws/bundles/app-bundle.zip'),
    getAppBundleState: vi.fn().mockResolvedValue(null),
    choosePreviewFolder: vi.fn().mockResolvedValue(null),
    downloadAndApplyAppBundle: vi.fn(),
    listActiveBundleForms: vi.fn().mockResolvedValue([]),
    getLocalToolsCliPath: vi.fn().mockResolvedValue(null),
    syncExternalConfig: vi.fn().mockResolvedValue(false),
    readBundleFormSpec: vi.fn(),
    scanBundleCustomQuestionTypes: vi.fn().mockResolvedValue({}),
    removeWorkspaceAttachment: vi.fn(),
    getObservation: vi.fn(),
    saveObservation: vi.fn(),
    importObservations: vi.fn(),
    markObservationsPushed: vi.fn(),
    getAppHealth: vi.fn().mockResolvedValue({
      workspacePath: null,
      dbPath: 'test-db',
      totalObservations: 0,
      dirtyCount: 0,
      totalAttachmentCount: 0,
      pendingAttachmentCount: 0,
      conflictCount: 0,
      lastSaveAt: null,
      lastPullAt: null,
      lastPushAt: null,
    }),
    resetLocalWorkspaceData: vi.fn().mockResolvedValue({}),
    synkLogin: vi.fn(),
    synkPull: vi.fn(),
    synkPush: vi.fn(),
  },
}));

describe('App shell', () => {
  it('waits for the original folder before loading any profile data', async () => {
    const blocked = {
      sandboxed: true,
      reconnectPath: '/Volumes/Field/Workspace',
    };
    vi.mocked(tauriClient.prepareDesktop)
      .mockResolvedValueOnce(blocked)
      .mockResolvedValueOnce(blocked)
      .mockRejectedValueOnce('Choose the original folder')
      .mockResolvedValueOnce({ sandboxed: true, reconnectPath: null });
    vi.mocked(tauriClient.getSettings).mockClear();
    render(<App />);
    expect(await screen.findByText(blocked.reconnectPath)).toBeInTheDocument();
    const choose = () =>
      screen.findByRole('button', { name: /choose original folder/i });
    fireEvent.click(await choose());
    expect(tauriClient.prepareDesktop).toHaveBeenLastCalledWith(true);
    fireEvent.click(await choose());
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Choose the original folder',
    );
    expect(tauriClient.getSettings).not.toHaveBeenCalled();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    fireEvent.click(await choose());
    expect(
      await screen.findByRole('heading', { name: 'Profiles' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Workbench')).toBeInTheDocument();
    expect(screen.queryByText('Move workspace…')).not.toBeInTheDocument();
    expect(tauriClient.getSettings).toHaveBeenCalled();
  });

  async function openSandboxWorkbench() {
    window.history.replaceState(null, '', '#/data/profiles');
    vi.mocked(tauriClient.prepareDesktop).mockResolvedValueOnce({
      sandboxed: true,
      reconnectPath: null,
    });
    render(<App />);
    await screen.findByRole('heading', { name: 'Profiles' });
    fireEvent.click(screen.getByRole('tab', { name: 'Workbench' }));
    expect(
      await screen.findByRole('heading', { name: 'Bundles' }),
    ).toBeInTheDocument();
    expect(tauriClient.upsertProfile).toHaveBeenCalledWith(
      expect.objectContaining({ defaultAppMode: 'workbench' }),
    );
    expect(screen.getByLabelText('Developer mode')).toBeInTheDocument();
    return within(screen.getByRole('navigation'));
  }

  it('leaves developer mode off when folder selection is cancelled', async () => {
    await openSandboxWorkbench();
    vi.mocked(tauriClient.upsertProfile).mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'On' }));
    await waitFor(() =>
      expect(tauriClient.choosePreviewFolder).toHaveBeenCalled(),
    );
    expect(tauriClient.upsertProfile).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Off' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('keeps a scripted form closed when access is declined', async () => {
    const nav = await openSandboxWorkbench();
    const formType = 'Household';
    vi.mocked(tauriClient.listActiveBundleForms).mockResolvedValue([
      { formType },
    ]);
    vi.mocked(tauriClient.readBundleFormSpec).mockResolvedValue({
      formType,
      formSchema: { type: 'object' },
      uiSchema: {},
    });
    vi.mocked(tauriClient.scanBundleCustomQuestionTypes).mockResolvedValueOnce({
      validators: { demo: { source: 'validator.js' } },
    });
    vi.mocked(confirm).mockResolvedValueOnce(false);
    fireEvent.click(nav.getByText('Form preview'));
    await screen.findByRole('option', { name: formType });
    fireEvent.change(screen.getByLabelText('Form type'), {
      target: { value: formType },
    });
    expect(await screen.findByText(/scripts were not allowed/)).toBeVisible();
    expect(document.querySelector('iframe')).toBeNull();
    vi.mocked(tauriClient.listActiveBundleForms).mockResolvedValue([]);
    vi.mocked(tauriClient.readBundleFormSpec).mockReset();
  });

  it('requires permission each time a sandboxed custom app opens', async () => {
    const nav = await openSandboxWorkbench();
    const bundle = {
      schemaVersion: 1,
      activeVersion: '1',
      activeHash: 'abc',
      downloadedAt: '2026-01-01T00:00:00Z',
      archivedVersions: [],
    };
    vi.mocked(tauriClient.getAppBundleState).mockResolvedValueOnce(bundle);
    fireEvent.click(nav.getByText('Custom app'));
    const allow = await screen.findByRole('button', {
      name: 'Allow and run app',
    });
    expect(screen.queryByTitle('Custom app')).not.toBeInTheDocument();
    fireEvent.click(allow);
    expect(await screen.findByTitle('Custom app')).toHaveAttribute(
      'sandbox',
      'allow-scripts allow-forms allow-same-origin',
    );

    fireEvent.click(screen.getByText('Reload app'));
    expect(screen.queryByTitle('Custom app')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Allow and run app'));
    fireEvent.click(nav.getByText('Bundles'));
    await screen.findByRole('heading', { name: 'Bundles' });
    vi.mocked(tauriClient.getAppBundleState).mockResolvedValueOnce(bundle);
    fireEvent.click(nav.getByText('Custom app'));
    expect(await screen.findByText('Allow and run app')).toBeInTheDocument();
    expect(screen.queryByTitle('Custom app')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Data' }));
    await screen.findByRole('heading', { name: 'Profiles' });
  });

  it('waits for the saved Workbench preference on a cold start', async () => {
    window.history.replaceState(null, '', '#/');
    useCustodianStore.setState({
      settingsHydrated: false,
      profiles: [],
      activeProfileId: '',
    });
    vi.mocked(tauriClient.prepareDesktop).mockResolvedValueOnce({
      sandboxed: true,
      reconnectPath: null,
    });
    const settings = {
      ...defaultSettings,
      profiles: [
        {
          ...defaultSettings.profiles[0],
          defaultAppMode: 'workbench' as const,
        },
      ],
    };
    vi.mocked(tauriClient.getSettings)
      .mockResolvedValueOnce(settings)
      .mockResolvedValueOnce(settings);
    render(<App />);
    await screen.findByRole('heading', { name: 'Bundles' });
    expect(screen.getByRole('tab', { name: 'Workbench' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Data' }));
    await screen.findByRole('heading', { name: 'Profiles' });
  });

  it('renders profiles home and primary navigation', async () => {
    window.history.replaceState(null, '', '#/');
    render(<App />);
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Profiles' }),
      ).toBeInTheDocument();
    });
    expect(screen.getByText('ODE Desktop')).toBeInTheDocument();
    const nav = screen.getByRole('navigation');
    expect(within(nav).getByText('Profiles')).toBeInTheDocument();
    expect(within(nav).getByText('Observations')).toBeInTheDocument();
    expect(within(nav).getByText('Import')).toBeInTheDocument();
    expect(within(nav).getByText('Sync')).toBeInTheDocument();
    expect(within(nav).getByText('About')).toBeInTheDocument();
    expect(within(nav).queryByText('Overview')).not.toBeInTheDocument();
    expect(within(nav).queryByText('Workspace')).not.toBeInTheDocument();
  });
});
