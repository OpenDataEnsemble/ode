import assert from 'node:assert/strict';
import test from 'node:test';
import { releaseVersion, submit } from './submit-windows-store.mjs';

const env = {
  RELEASE_TAG: 'v1.10.0',
  STORE_MODE: 'Manual',
  PARTNER_CENTER_TENANT_ID: 'tenant',
  PARTNER_CENTER_CLIENT_ID: 'client',
  PARTNER_CENTER_CLIENT_SECRET: 'secret',
};
const archive = Buffer.from('test zip');

function fixture() {
  const app = {
    id: '9NJW9HTGLJHX',
    packageFamilyName: 'OpenDataEnsemble.ODEDesktop_bqwkxt6va8px6',
    lastPublishedApplicationSubmission: { id: '11' },
    pendingApplicationSubmission: null,
  };
  const live = {
    id: '11',
    pricing: { priceId: 'Free' },
    targetPublishMode: 'Immediate',
    listings: { en: { name: 'ODE Desktop' } },
    notesForCertification: 'private',
    applicationPackages: [
      {
        fileName: 'old.msixbundle',
        version: '1.9.0.0',
        fileStatus: 'Uploaded',
      },
    ],
  };
  const draft = {
    ...structuredClone(live),
    id: '12',
    status: 'PendingCommit',
    fileUploadUrl: 'https://test.blob.core.windows.net/upload?sig=private',
  };
  const calls = [];
  const statuses = ['CommitStarted', 'PreProcessing'];
  const control = { upload: 201, changeMode: false };
  const request = async (url, options) => {
    const { hostname, pathname } = new URL(url);
    const route =
      options.method +
      ' ' +
      pathname.replace('/v1.0/my/applications/' + app.id, '');
    calls.push(route);
    assert.equal(options.redirect, 'error');
    if (hostname === 'login.microsoftonline.com')
      return Response.json({ access_token: 'token' });
    if (hostname === 'test.blob.core.windows.net') {
      assert.equal(options.headers.Authorization, undefined);
      assert.equal(options.body, archive);
      assert.equal(options.headers['x-ms-blob-type'], 'BlockBlob');
      return new Response(null, { status: control.upload });
    }
    assert.equal(hostname, 'manage.devcenter.microsoft.com');
    assert.equal(options.headers.Authorization, 'Bearer token');
    switch (route) {
      case 'GET ':
        return Response.json(app);
      case 'GET /submissions/11':
        return Response.json(live);
      case 'POST /submissions':
        return Response.json(draft);
      case 'PUT /submissions/12': {
        const data = JSON.parse(options.body);
        control.saved = structuredClone(data);
        if (control.changeMode) data.targetPublishMode = 'Immediate';
        return Response.json(data);
      }
      case 'POST /submissions/12/commit':
        return new Response(null, { status: 202 });
      case 'GET /submissions/12/status':
        return Response.json({ status: statuses.shift() || 'CommitStarted' });
      default:
        throw new Error('Unexpected route');
    }
  };
  const run = (overrides = {}) =>
    submit({ ...env, ...overrides }, archive, request, async () => {});
  return { app, live, draft, calls, statuses, control, run };
}

test('only stable Windows versions are accepted', () => {
  assert.equal(releaseVersion('v1.4.1'), '1.4.1.0');
  for (const tag of [
    'v1.4.1-beta.1',
    '1.4.1',
    'v1.2',
    'v1.02.3',
    'v1.65536.1',
    'v0.1.0',
  ]) {
    assert.throws(() => releaseVersion(tag));
  }
});

for (const mode of ['Manual', 'Immediate']) {
  test(
    mode + ' preserves listings and replaces only the old package',
    async () => {
      const { run, live, calls, control } = fixture();
      assert.deepEqual(await run({ STORE_MODE: mode }), {
        id: '12',
        status: 'PreProcessing',
        mode,
      });
      const saved = control.saved;
      assert.equal(saved.targetPublishMode, mode);
      for (const key of ['pricing', 'listings', 'notesForCertification'])
        assert.deepEqual(saved[key], live[key]);
      assert.deepEqual(
        saved.applicationPackages.map(p => [p.fileName, p.fileStatus]),
        [
          ['old.msixbundle', 'PendingDelete'],
          ['ODEDesktop_1.10.0.0_x64_arm64.msixbundle', 'PendingUpload'],
        ],
      );
      assert.deepEqual(calls.slice(-4), [
        'PUT /upload',
        'POST /submissions/12/commit',
        'GET /submissions/12/status',
        'GET /submissions/12/status',
      ]);
    },
  );
}

for (const [name, change, error] of [
  [
    'first publication',
    f => {
      f.app.lastPublishedApplicationSubmission = null;
    },
    /first release/,
  ],
  [
    'wrong identity',
    f => {
      f.app.packageFamilyName = 'other';
    },
    /expected/i,
  ],
  [
    'existing submission',
    f => {
      f.app.pendingApplicationSubmission = { id: '13' };
    },
    /pending/i,
  ],
  [
    'same version',
    f => {
      f.live.applicationPackages[0].version = '1.10.0.0';
    },
    /newer/,
  ],
  [
    'downgrade',
    f => {
      f.live.applicationPackages[0].version = '2.0.0.0';
    },
    /newer/,
  ],
  [
    'multiple packages',
    f => {
      f.live.applicationPackages.push({});
    },
    /one published/,
  ],
  [
    'unclear pricing',
    f => {
      f.live.pricing.priceId = 'Base';
    },
    /pricing/,
  ],
  [
    'gradual rollout',
    f => {
      f.live.packageDeliveryOptions = {
        packageRollout: { isPackageRollout: true },
      };
    },
    /rollout/,
  ],
]) {
  test('no draft created for ' + name, async () => {
    const f = fixture();
    change(f);
    await assert.rejects(f.run(), error);
    assert.ok(!f.calls.includes('POST /submissions'));
  });
}

test('missing secrets and invalid modes stop before authentication', async () => {
  const f = fixture();
  await assert.rejects(
    f.run({ PARTNER_CENTER_CLIENT_SECRET: '' }),
    /credentials/,
  );
  await assert.rejects(f.run({ STORE_MODE: 'unknown' }), /mode/);
  assert.equal(f.calls.length, 0);
});

test('invalid upload destinations, unexpected holds and failed uploads never commit', async () => {
  for (const change of [
    f => {
      f.draft.fileUploadUrl = 'https://example.org/?sig=private';
    },
    f => {
      f.control.changeMode = true;
    },
    f => {
      f.control.upload = 403;
    },
  ]) {
    const f = fixture();
    change(f);
    await assert.rejects(f.run(), /destination|confirm|HTTP 403/);
    assert.ok(
      !f.calls.some(c => c.includes('/commit') || c.startsWith('DELETE')),
    );
  }
});

test('processing errors and timeouts fail without repeating the commit', async () => {
  for (const status of ['CommitFailed', 'CommitStarted']) {
    const f = fixture();
    f.statuses.splice(0, 2, status);
    await assert.rejects(f.run(), /submission 12/);
    assert.equal(f.calls.filter(c => c.endsWith('/commit')).length, 1);
  }
});
