import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { CustomAppEmbed } from './CustomAppEmbed';
import { FormplayerEmbed } from './FormplayerEmbed';
import { tauriClient } from '../lib/tauriClient';

vi.mock('../store/useCustodianStore', () => ({
  useCustodianStore: () => 'test-profile',
}));

vi.mock('../lib/tauriClient', () => ({
  tauriClient: {
    getSettings: vi.fn().mockResolvedValue({
      activeProfileId: 'test-profile',
      profiles: [{ id: 'test-profile' }],
    }),
    getWorkspace: vi.fn(),
    readWorkspaceTextFile: vi.fn(),
    writeWorkspaceFile: vi.fn(),
  },
}));

vi.mock('@tauri-apps/api/path', () => ({
  join: (...parts: string[]) => parts.join('/'),
  dirname: (path: string) => path.slice(0, path.lastIndexOf('/')),
}));

vi.mock('@tauri-apps/api/core', () => ({
  convertFileSrc: (path: string) => 'https://asset.localhost' + path,
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const form = {
  formType: 'survey',
  observationId: null,
  params: {},
  savedData: {},
};

it('cancels the Formplayer request when the selection is cleared', async () => {
  const fetchIndex = vi
    .fn<typeof fetch>()
    .mockImplementation(() => new Promise<Response>(() => {}));
  vi.stubGlobal('fetch', fetchIndex);
  const { rerender } = render(<FormplayerEmbed formInitData={form} />);
  await waitFor(() => expect(fetchIndex).toHaveBeenCalledOnce());
  const signal = fetchIndex.mock.calls[0][1]?.signal;
  expect(signal?.aborted).toBe(false);
  rerender(<FormplayerEmbed formInitData={null} />);
  expect(signal?.aborted).toBe(true);
  expect(screen.queryByTitle('Formplayer preview')).toBeNull();
});

it('detaches the old load handler when a preview is replaced', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockImplementation(
        async () =>
          new Response(
            '<html><head><title>Formulus Form Player</title></head></html>',
          ),
      ),
  );
  const ready = vi.fn();
  const { unmount } = render(
    <FormplayerEmbed formInitData={form} onContentWindowReady={ready} />,
  );
  const frame = screen.getByTitle('Formplayer preview');
  await waitFor(() => expect(frame.onload).toBeTypeOf('function'));
  const lateLoad = frame.onload;
  unmount();
  expect(frame.onload).toBeNull();
  ready.mockClear();
  lateLoad?.call(frame, new Event('load'));
  expect(ready).not.toHaveBeenCalled();
});

it('stops a stale custom app load before reading or writing a workspace', async () => {
  let finish!: (path: string) => void;
  const workspace = new Promise<string>(resolve => {
    finish = resolve;
  });
  vi.mocked(tauriClient.getWorkspace).mockReturnValueOnce(workspace);
  const { unmount } = render(
    <CustomAppEmbed mountKey="one" mode="developer" />,
  );
  await waitFor(() => expect(tauriClient.getWorkspace).toHaveBeenCalledOnce());
  unmount();
  await act(async () => {
    finish('/old-workspace');
    await workspace;
  });
  expect(tauriClient.readWorkspaceTextFile).not.toHaveBeenCalled();
  expect(tauriClient.writeWorkspaceFile).not.toHaveBeenCalled();
});
