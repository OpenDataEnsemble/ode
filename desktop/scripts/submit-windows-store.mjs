// Node 24. Only the release job has Partner Center credentials.
import { readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';

const storeId = '9NJW9HTGLJHX';
const family = 'OpenDataEnsemble.ODEDesktop_bqwkxt6va8px6';
const resource = 'https://manage.devcenter.microsoft.com';
const appUrl = resource + '/v1.0/my/applications/' + storeId;

export function releaseVersion(tag) {
  if (
    !/^v[1-9]\d*\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(tag) ||
    tag
      .slice(1)
      .split('.')
      .some(n => Number(n) > 65535)
  ) {
    throw new Error('A stable vMAJOR.MINOR.PATCH release tag is required.');
  }
  return tag.slice(1) + '.0';
}

export function versionKey(version) {
  if (!/^\d+\.\d+\.\d+\.\d+$/.test(version))
    throw new Error('Missing Store package version.');
  return version.split('.').reduce((key, n) => key * 65536n + BigInt(n), 0n);
}

// A submission is cloned from the published app. Change only the one Windows
// bundle and its release mode. Refuse ambiguous lineups and pricing defaults.
function oldBundle(submission, version) {
  const packages = submission.applicationPackages;
  if (
    !Array.isArray(packages) ||
    packages.length !== 1 ||
    !/\.msixbundle$/i.test(packages[0].fileName) ||
    !['Uploaded', 'None'].includes(packages[0].fileStatus)
  ) {
    throw new Error(
      'Expected one published MSIX bundle. Review packages in Partner Center.',
    );
  }
  if (versionKey(packages[0].version) >= versionKey(version)) {
    throw new Error('The Store already has this version or a newer one.');
  }
  if (
    !/^(Free|Tier\d+)$/i.test(submission.pricing?.priceId) ||
    submission.packageDeliveryOptions?.packageRollout?.isPackageRollout
  ) {
    throw new Error(
      'Review Store pricing or gradual rollout settings before updating.',
    );
  }
  return packages[0];
}

export async function submit(env, archive, request = fetch, sleep = delay) {
  const {
    RELEASE_TAG: tag,
    STORE_MODE: mode,
    PARTNER_CENTER_TENANT_ID: tenant,
    PARTNER_CENTER_CLIENT_ID: client,
    PARTNER_CENTER_CLIENT_SECRET: secret,
  } = env;
  const version = releaseVersion(tag);
  if (!['Manual', 'Immediate'].includes(mode))
    throw new Error('Invalid Store mode.');
  if (!tenant || !client || !secret)
    throw new Error('Missing Partner Center credentials.');

  // Never log response bodies, the bearer token, reviewer notes or the SAS URI.
  async function send(label, url, options) {
    let response;
    try {
      response = await request(url, {
        ...options,
        redirect: 'error',
        signal: AbortSignal.timeout(180000),
      });
    } catch {
      throw new Error(label + ' failed. Check Partner Center before retrying.');
    }
    if (!response.ok)
      throw new Error(label + ' returned HTTP ' + response.status);
    return response;
  }

  const auth = await send(
    'Entra authentication',
    'https://login.microsoftonline.com/' +
      encodeURIComponent(tenant) +
      '/oauth2/token',
    {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'client_credentials',
        resource,
        client_id: client,
        client_secret: secret,
      }),
    },
  );
  const token = (await auth.json()).access_token;
  if (!token) throw new Error('No Partner Center token returned.');
  async function api(path, method = 'GET', data) {
    const res = await send(
      'Partner Center ' + method + ' ' + path,
      appUrl + path,
      {
        method,
        headers: {
          Authorization: 'Bearer ' + token,
          'Content-Type': 'application/json',
        },
        body: data === undefined ? undefined : JSON.stringify(data),
      },
    );
    if (!path.endsWith('/commit')) return res.json();
  }

  const app = await api('');
  const live = app.lastPublishedApplicationSubmission?.id;
  if (
    app.id !== storeId ||
    app.packageFamilyName !== family ||
    !/^\d+$/.test(live)
  ) {
    throw new Error(
      'Expected the published ODE Desktop listing. Complete the first release manually.',
    );
  }
  if (app.pendingApplicationSubmission)
    throw new Error('Pending submission exists. Leaving it untouched.');
  const published = await api('/submissions/' + live);
  oldBundle(published, version);

  // Never delete, resume or commit another submission, including after a failed upload.
  const draft = await api('/submissions', 'POST');
  if (
    !/^\d+$/.test(draft.id) ||
    draft.id === live ||
    draft.status !== 'PendingCommit'
  ) {
    throw new Error('Unexpected submission returned. Review Partner Center.');
  }
  const path = '/submissions/' + draft.id;
  const blob = new URL(draft.fileUploadUrl);
  if (
    blob.protocol !== 'https:' ||
    !blob.hostname.endsWith('.blob.core.windows.net')
  ) {
    throw new Error('Unexpected Azure upload destination.');
  }
  const old = oldBundle(draft, version);
  old.fileStatus = 'PendingDelete';
  draft.applicationPackages.push({
    fileName: 'ODEDesktop_' + version + '_x64_arm64.msixbundle',
    fileStatus: 'PendingUpload',
    minimumDirectXVersion: 'None',
    minimumSystemRam: 'None',
  });
  draft.targetPublishMode = mode;
  const saved = await api(path, 'PUT', draft);
  if (
    saved.id !== draft.id ||
    saved.targetPublishMode !== mode ||
    !saved.applicationPackages?.some(
      pkg =>
        pkg.fileName === draft.applicationPackages[1].fileName &&
        pkg.fileStatus === 'PendingUpload',
    )
  ) {
    throw new Error(
      'Store did not confirm the requested bundle and publishing mode.',
    );
  }
  await send('Bundle upload', blob, {
    method: 'PUT',
    headers: {
      'x-ms-blob-type': 'BlockBlob',
      'Content-Type': 'application/zip',
    },
    body: archive,
  });
  await api(path + '/commit', 'POST');

  for (let i = 0; i < 30; i++) {
    const { status } = await api(path + '/status');
    if (
      [
        'PreProcessing',
        'Certification',
        'PendingPublication',
        'Release',
        'Publishing',
        'Published',
      ].includes(status)
    )
      return { id: draft.id, status, mode };
    if (!['PendingCommit', 'CommitStarted'].includes(status)) {
      throw new Error(
        'Check submission ' + draft.id + ' for Store processing errors.',
      );
    }
    await sleep(10000);
  }
  throw new Error(
    'Commit still pending. Check submission ' + draft.id + ' before retrying.',
  );
}

if (import.meta.main) {
  try {
    const result = await submit(process.env, readFileSync('submission.zip'));
    console.log(
      'Partner Center submission',
      result.id,
      result.status,
      result.mode,
    );
  } catch (error) {
    // Parser and URL errors can contain signed URLs or private response data.
    console.error(
      error.constructor === Error
        ? error.message
        : 'Check the Partner Center response.',
    );
    process.exitCode = 1;
  }
}
