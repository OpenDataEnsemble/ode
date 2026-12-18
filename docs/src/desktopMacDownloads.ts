export type ReleaseAsset = {
  name: string;
  browser_download_url: string;
};

// Older stable releases still have separate Apple silicon and Intel installers.
export function desktopMacDownloads(assets: ReleaseAsset[]) {
  function installer(arch: string, extension: string) {
    return assets.find(({name}) => {
      const file = name.toLowerCase();
      return file.startsWith(`ode-desktop-darwin-${arch}-`) && file.endsWith(extension);
    });
  }

  const universal = installer('universal', '.dmg');
  if (universal) {
    return [{
      label: 'macOS — Universal',
      platform: 'macOS',
      architecture: 'universal',
      asset: universal,
      note: 'Apple silicon and Intel Macs',
    }] as const;
  }

  return [
    {
      label: 'macOS — Apple silicon',
      platform: 'macOS',
      architecture: 'arm64',
      asset: installer('arm64', '.dmg') ?? installer('arm64', '.zip'),
      note: 'M-series Mac',
    },
    {
      label: 'macOS — Intel',
      platform: 'macOS',
      architecture: 'amd64',
      asset: installer('amd64', '.dmg') ?? installer('amd64', '.zip'),
      note: 'Intel Mac',
    },
  ] as const;
}
