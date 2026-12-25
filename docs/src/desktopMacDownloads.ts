export type ReleaseAsset = {
  name: string;
  browser_download_url: string;
};

type Release = {
  tag_name: string;
  assets: ReleaseAsset[];
  draft?: boolean;
  prerelease?: boolean;
};

// Only the isolated signing job emits this filename after notarization,
// stapling and Gatekeeper checks. Never promote an ad-hoc DMG to this link.
export function notarizedMacDownload(
  release: Release | null,
): ReleaseAsset | undefined {
  if (
    !release ||
    release.draft ||
    release.prerelease ||
    !/^v\d+\.\d+\.\d+$/.test(release.tag_name) ||
    !Array.isArray(release.assets)
  ) {
    return undefined;
  }

  const name = `ode-desktop-darwin-universal-${release.tag_name.slice(1)}-notarized.dmg`;
  const url = `https://github.com/OpenDataEnsemble/ode/releases/download/${release.tag_name}/${name}`;
  return release.assets.find(
    (asset) => asset.name === name && asset.browser_download_url === url,
  );
}

// Older stable releases still have separate Apple silicon and Intel installers.
export function desktopMacDownloads(assets: ReleaseAsset[]) {
  function installer(arch: string, extension: string) {
    return assets.find(({name}) => {
      const file = name.toLowerCase();
      return file.startsWith(`ode-desktop-darwin-${arch}-`) && file.endsWith(extension) && !file.endsWith('-notarized.dmg');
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
