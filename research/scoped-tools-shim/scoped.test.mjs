import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { registerScopedToolsShim } from './register.mjs';

test('only the admitted importer resolves the legacy tools entry', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'scoped-tools-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const pkg = join(dir, 'node_modules/@deepseek-ai/dsh-tools');
  await mkdir(pkg, { recursive: true });
  await writeFile(join(pkg, 'package.json'), JSON.stringify({type: 'module', exports: {'.': './native.js', './extra': './extra.js'}}));
  await writeFile(join(pkg, 'native.js'), 'export default "native"');
  await writeFile(join(pkg, 'extra.js'), 'export default "extra"');
  const url = name => pathToFileURL(join(dir, name)).href;
  const entry = 'import tools from "@deepseek-ai/dsh-tools"; import extra from "@deepseek-ai/dsh-tools/extra"; export default [tools, extra]';
  for (const name of ['target.mjs', 'control.mjs']) await writeFile(join(dir, name), entry);
  await writeFile(join(dir, 'adapter.mjs'), 'import tools from "@deepseek-ai/dsh-tools"; export default tools + "-adapted"');
  const generation2 = url('target.mjs') + '?generation=2';
  const hook = registerScopedToolsShim({ importerURLs: [url('target.mjs'), generation2], adapterURL: url('adapter.mjs') });
  try {
    assert.deepEqual((await import(url('target.mjs'))).default, ['native-adapted', 'extra']);
    assert.deepEqual((await import(url('control.mjs'))).default, ['native', 'extra']);
  } finally {
    hook.deregister();
  }
  assert.deepEqual((await import(generation2)).default, ['native', 'extra']);
});
