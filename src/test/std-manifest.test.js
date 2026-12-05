import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateDeclaration } from 'dsh-compat-spec';
import { declarationExtension, declarationExtensionDefinition as rule } from 'dsh-compat-spec/std-manifest';

function sample() {
  return {
    schemaVersion: '0.1.0-draft.1',
    plugin: { id: 'reader', version: 'local build' },
    capabilities: { required: ['read notes'], optional: [] },
    resources: [{ kind: 'slot', name: 'notes', scope: 'author label' }],
  };
}

test('legacy declaration travels unchanged at a private std extension coordinate', () => {
  const input = sample();
  const row = declarationExtension(input);
  assert.deepEqual(row, {
    apiVersion: 'dsh-compat-spec.local/v1alpha1', kind: 'PluginDeclaration',
    metadata: { name: 'compat-declaration' }, spec: input,
  });
  assert.equal(row.apiVersion, rule.apiVersion);
  assert.equal(row.kind, rule.kind);
  assert.equal(row.spec, input);
  rule.validateMetadata(row.metadata);
  assert.equal(rule.validateSpec(row.spec), input);
});

test('the config revision keeps its schema and its envelope-only warning', () => {
  const input = { ...sample(), schemaVersion: '0.2.0-draft.1', configSchema: false };
  const { spec } = declarationExtension(input);
  const report = validateDeclaration(rule.validateSpec(spec));
  assert.equal(report.valid, true);
  assert.deepEqual(report.issues.map(({ code }) => code), ['UNVERIFIED_CONFIG_SCHEMA']);
  assert.equal(spec.configSchema, false);
});

test('unknown revision and malformed known declaration fail through both entry points', () => {
  for (const validate of [declarationExtension, rule.validateSpec]) {
    for (const [input, path] of [
      [{ ...sample(), schemaVersion: 'future' }, 'schemaVersion'],
      [{ ...sample(), resources: null }, 'resources'],
      [{ ...sample(), schemaVersion: '0.2.0-draft.1' }, 'configSchema'],
    ]) {
      assert.throws(() => validate(input), (error) =>
        error.name === 'DeclarationValidationError' && error.issues.some(i => i.path === path));
    }
  }
});

test('catalog rule refuses other extension names even with a valid payload', () => {
  assert.throws(() => rule.validateMetadata({ name: 'other' }), TypeError);
});
