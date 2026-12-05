// Emit runnable JavaScript from each pinned repository's actual core/manifest
// TypeScript. Keep its package.json exports and same-revision dependencies.
import { stripTypeScriptTypes } from 'node:module';
import { mkdir, readdir, readFile, symlink, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const root = resolve(process.argv[2]);
const revision = execFileSync('git', ['-C', root, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
if (revision !== process.argv[3]) throw Error(`unexpected revision ${revision}`);
for (const name of ['core', 'manifest']) {
  const pkg = join(root, 'packages', name);
  const src = join(pkg, 'src');
  for (const entry of await readdir(src, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.ts')) continue;
    const path = join(entry.parentPath, entry.name);
    const target = join(pkg, 'lib', relative(src, path).replace(/\.ts$/, '.js'));
    await mkdir(dirname(target), { recursive: true });
    const code = stripTypeScriptTypes(await readFile(path, 'utf8'), { mode: 'transform' });
    await writeFile(target, code);
  }
}
const scope = join(root, 'node_modules', '@dsh-std');
await mkdir(scope, { recursive: true });
await symlink(join(root, 'packages/core'), join(scope, 'core'), 'dir');
const entry = join(root, 'packages/manifest/lib/index.js');
const url = pathToFileURL(entry).href;
console.log({ revision, url, sha256: createHash('sha256').update(await readFile(entry)).digest('hex') });
execFileSync(process.execPath, ['tools/verify-std-manifest.mjs', url], { stdio: 'inherit' });
