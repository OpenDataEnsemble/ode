import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const sample = JSON.parse(readFileSync(new URL('sample.json', import.meta.url)));
const [expectedDir, actualDir] = process.argv.slice(2);
assert.ok(!actualDir || expectedDir, 'Provide both folders for a comparison');

function load(dir) {
  const manifest = dir ? JSON.parse(readFileSync(join(dir, 'sample.json'))) : sample;
  const originals = join(dir || import.meta.dirname, 'originals');
  const files = [];
  const ids = new Set();
  assert.equal(manifest.version, 1);
  assert.deepEqual(manifest.counts, { A: 5, B: 5 });
  assert.equal(manifest.records.length, 10);
  const records = manifest.records.map(row => {
    const spec = sample.records.find(item => item.key === row.key);
    assert.ok(spec && /^[AB]0[1-5]$/.test(row.key), 'Unexpected sample key');
    assert.equal(row.profile, row.key[0], row.key);
    assert.equal(row.name, 'Site ' + row.key.slice(1), row.key);
    assert.equal(row.original?.kind, spec.original?.kind, row.key);
    if (dir) {
      for (const field of ['id', 'revision', 'formVersion']) {
        assert.ok(String(row[field] ?? '').trim(), row.key + ' needs ' + field);
      }
      assert.ok(!ids.has(row.id), 'Duplicate observation ID');
      ids.add(row.id);
    }
    if (row.original) {
      const { file, bytes, sha256, reference } = row.original;
      if (dir) assert.ok(reference?.trim(), row.key + ' needs its attachment reference');
      assert.match(file, /^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/);
      files.push(file);
      const data = readFileSync(join(originals, file));
      assert.equal(data.length, bytes, file);
      assert.equal(createHash('sha256').update(data).digest('hex'), sha256, file);
    }
    return row;
  });
  records.sort((a, b) => a.key.localeCompare(b.key));
  assert.deepEqual(records.map(row => row.key), 'A01 A02 A03 A04 A05 B01 B02 B03 B04 B05'.split(' '));
  assert.equal(new Set(files).size, 6);
  assert.deepEqual(readdirSync(originals).sort(), files.sort());
  return records;
}

const baseline = load(expectedDir);
if (actualDir) assert.deepEqual(load(actualDir), baseline);
console.log('Verified five records per profile and six original files' +
  (actualDir ? ' across both snapshots.' : ' in one snapshot.'));
