import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const read = f => fs.readFile(path.join(ROOT, f), 'utf8');

test('preservation policy and fork docs exist and are linked', async () => {
  const preservation = await read('PRESERVATION.md');
  const fork = await read('FORK.md');
  const responsible = await read('RESPONSIBLE-USE.md');
  const readme = await read('README.md');

  assert.match(preservation, /encrypted/i);
  assert.match(preservation, /abandon/i);
  assert.match(preservation, /provenance/i);
  assert.match(fork, /Rust target/i);
  assert.match(fork, /PRESERVATION\.md/);
  assert.match(responsible, /preservation/i);
  assert.match(readme, /PRESERVATION\.md/);
  assert.match(readme, /FORK\.md/);
});
