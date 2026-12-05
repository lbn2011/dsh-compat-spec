// Run explicitly with the module URL of the std manifest build being verified.
import assert from 'node:assert/strict';
import { declarationExtension, declarationExtensionDefinition } from 'dsh-compat-spec/std-manifest';

const moduleUrl = process.argv[2];
if (!moduleUrl?.startsWith('file:')) throw new TypeError('Pass the file: URL of the built @dsh-std/manifest entry');
const { ManifestDefinitionCatalog } = await import(moduleUrl);
const catalog = new ManifestDefinitionCatalog();
const spec = {
  schemaVersion: '0.1.0-draft.1', plugin: { id: 'sample', version: 'opaque' },
  capabilities: { required: [], optional: [] }, resources: [],
};
const row = declarationExtension(spec);
const component = {
  apiVersion: 'manifest.dsh/internal/v1alpha1', kind: 'Component',
  metadata: { name: 'example.reader', version: '1.0.0' },
  spec: { facets: [{ name: 'host', extensions: [row] }] },
};
const remove = catalog.registerExtension(declarationExtensionDefinition);
try {
  assert.deepEqual(catalog.validate(component).issues, []);
  const invalid = structuredClone(component);
  invalid.spec.facets[0].extensions[0].spec.schemaVersion = 'future';
  const report = catalog.validate(invalid);
  assert.equal(report.compatible, false);
  assert.deepEqual(report.issues.map(i => i.code), ['invalid-extension']);
} finally {
  remove();
}
assert.deepEqual(catalog.validate(component).issues.map(i => i.code), ['unknown-extension']);
