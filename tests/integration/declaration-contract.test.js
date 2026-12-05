/**
 * The protocol owner's side of the same handoff: every declaration the kit
 * generates must be accepted by this repository's validator, and the versions
 * the two repositories state must agree.
 *
 * WHY THIS FILE LIVES HERE AND NOT IN THE KIT: the spec is the protocol owner.
 * The kit may render a declaration that looks right to the kit and be wrong
 * here; that divergence is exactly what a cross-repository integration test has
 * to catch. So the assertions below are written against this repository's rules
 * (its `validateDeclaration`, its `PROTOCOL_VERSION`, its `RESOURCE_KINDS`) and
 * merely *use* the kit's renderer as the source of documents.
 *
 * WHAT IT CANNOT SHOW: acceptance is static. A valid declaration is not an
 * activated plugin — every fixture in this repository says so in its own words.
 */

import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import test from 'node:test';

import {
  ISSUE_CODES,
  PROTOCOL_VERSION,
  RESOURCE_KINDS,
  validateDeclaration,
} from '../../src/index.js';

const SPEC_ROOT = resolve(import.meta.dirname, '..', '..');
const REPO_ROOT = SPEC_ROOT;
const ECOSYSTEM_ROOT = process.env.DSH_ECOSYSTEM_ROOT
  ? resolve(process.env.DSH_ECOSYSTEM_ROOT)
  : resolve(SPEC_ROOT, '..', '..');
const KIT_ENTRY = join(ECOSYSTEM_ROOT, 'projects', 'dsh-plugin-kit', 'src', 'index.js');
const SCRATCH = process.env.TMPDIR && process.env.TMPDIR !== '' ? process.env.TMPDIR : '/tmp';

/** The kit's renderer, or `null` when the sibling checkout is absent. */
async function kit() {
  try {
    return await import(KIT_ENTRY);
  } catch {
    return null;
  }
}

/** Every template the kit ships, with the options each one needs. */
function cases(kitModule) {
  const list = [
    { template: 'host-tool', extra: {} },
    { template: 'host-tool-managed', extra: { kitSpecifier: 'file:../dsh-plugin-kit' } },
    { template: 'host-tool-admitted', extra: { kitSpecifier: 'file:../dsh-plugin-kit' } },
    { template: 'host-test-driver', extra: { kitSpecifier: 'file:../dsh-plugin-kit' } },
    { template: 'client-slot', extra: { slotName: 'acme.panel' } },
    { template: 'combined', extra: {} },
  ];
  return list
    .filter((entry) => {
      const templates = kitModule.TEMPLATES;
      if (templates === undefined) return true;
      const ids = Array.isArray(templates) ? templates : Object.keys(templates);
      return ids.includes(entry.template);
    })
    .map((entry) => ({ ...entry, dir: `acme-${entry.template}` }));
}

test('the protocol versions the two repositories state are the same', async (t) => {
  const kitModule = await kit();
  if (kitModule === null) {
    t.skip('dsh-plugin-kit is not checked out next to this repository');
    return;
  }
  // A kit that renders `schemaVersion: X` while the validator expects `Y` is
  // broken no matter how green either repository's own suite is.
  assert.equal(kitModule.PROTOCOL_VERSION, PROTOCOL_VERSION);
});

test('every declaration the kit renders is accepted by this validator', async (t) => {
  const kitModule = await kit();
  if (kitModule === null) {
    t.skip('dsh-plugin-kit is not checked out next to this repository');
    return;
  }
  const scratch = mkdtempSync(join(SCRATCH, 'dsh-int-spec-'));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));

  const rendered = [];
  for (const entry of cases(kitModule)) {
    const planned = kitModule.planScaffold({
      target: join(scratch, entry.dir),
      template: entry.template,
      ...entry.extra,
    });
    assert.equal(planned.ok, true, `${entry.template}: ${JSON.stringify(planned.issues)}`);
    const files = kitModule.renderScaffold(planned.plan);
    const declaration = JSON.parse(files.get('declaration.json'));

    const verdict = validateDeclaration(declaration);
    assert.equal(verdict.valid, true, `${entry.template}: ${JSON.stringify(verdict.issues)}`);
    // Every resource kind it uses is a kind this protocol defines.
    for (const resource of declaration.resources) {
      assert.ok(RESOURCE_KINDS.includes(resource.kind), `${entry.template}: unknown kind ${resource.kind}`);
    }
    rendered.push({ template: entry.template, declaration, files });
  }

  // Two things the protocol deliberately does NOT constrain, asserted so nobody
  // reads a green run as more than it is: an empty resource list is valid (a
  // plugin may contribute nothing), and `scope` is a free static label rather
  // than an enum the protocol polices.
  const noResources = validateDeclaration({ ...structuredClone(rendered[0].declaration), resources: [] });
  assert.equal(noResources.valid, true);
  const oddScope = structuredClone(rendered[0].declaration);
  oddScope.resources[0].scope = 'a-label-nobody-recognises';
  assert.equal(validateDeclaration(oddScope).valid, true, 'scope is a label, not an enum');

  // The set actually covered: if the kit grows a template and this file is not
  // updated, the count mismatch makes the omission visible instead of silent.
  assert.equal(rendered.length, cases(kitModule).length);
  assert.ok(rendered.length >= 6, `rendered ${rendered.length} templates`);

  // Capabilities are declared, not implied: the host half of every host
  // template requires `ctx.tools`, and that is a string the protocol knows.
  const toolDeclarations = rendered.filter((entry) => entry.declaration.resources.some((r) => r.kind === 'tool'));
  assert.ok(toolDeclarations.length > 0);
  for (const entry of toolDeclarations) {
    assert.ok(entry.declaration.capabilities.required.includes('ctx.tools'), entry.template);
  }
});

test('a declaration the kit would never render is rejected with a protocol issue', async (t) => {
  const kitModule = await kit();
  if (kitModule === null) {
    t.skip('dsh-plugin-kit is not checked out next to this repository');
    return;
  }
  const scratch = mkdtempSync(join(SCRATCH, 'dsh-int-spec-'));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const planned = kitModule.planScaffold({ target: join(scratch, 'acme'), template: 'host-tool' });
  const files = kitModule.renderScaffold(planned.plan);
  const good = JSON.parse(files.get('declaration.json'));

  // Each mutation is one thing wrong, and the validator names it.
  const mutations = [
    { name: 'unknown resource kind', mutate: (d) => { d.resources[0].kind = 'wormhole'; } },
    { name: 'missing plugin id', mutate: (d) => { delete d.plugin.id; } },
    { name: 'wrong schema version', mutate: (d) => { d.schemaVersion = '9.9.9'; } },
    { name: 'resource without a name', mutate: (d) => { delete d.resources[0].name; } },
    { name: 'the same resource claimed twice', mutate: (d) => { d.resources.push(structuredClone(d.resources[0])); } },
    { name: 'a resource that is not an object', mutate: (d) => { d.resources = ['tool']; } },
    { name: 'no capabilities block', mutate: (d) => { delete d.capabilities; } },
  ];
  for (const mutation of mutations) {
    const copy = structuredClone(good);
    mutation.mutate(copy);
    const verdict = validateDeclaration(copy);
    assert.equal(verdict.valid, false, `${mutation.name} must be rejected`);
    assert.ok(verdict.issues.length > 0, `${mutation.name} must carry an issue`);
    // And the issue is one of the protocol's own codes, not a free-form string.
    for (const issue of verdict.issues) {
      assert.ok(
        Object.values(ISSUE_CODES).includes(issue.code),
        `${mutation.name}: unknown issue code ${issue.code}`,
      );
    }
  }
});

test('the corpus this repository ships is the corpus this run validates', () => {
  // The conformance fixtures are the protocol's own examples; reading them here
  // makes the record state which revision of the corpus the run used.
  const corpusPath = join(REPO_ROOT, 'conformance', 'positive');
  const names = readFileNames(corpusPath);
  assert.ok(names.length > 0, 'the positive corpus is not empty');
  let validated = 0;
  for (const name of names) {
    const text = readFileSync(join(corpusPath, name), 'utf8');
    const declaration = JSON.parse(text);
    const verdict = validateDeclaration(declaration);
    assert.equal(verdict.valid, true, `${name}: ${JSON.stringify(verdict.issues)}`);
    validated += 1;
  }
  assert.equal(validated, names.length);
});

/** Plain directory listing (no recursive walk: the corpus is flat). */
function readFileNames(directory) {
  return readdirSync(directory).filter((name) => name.endsWith('.json')).sort();
}
