import { assertValidDeclaration } from './index.js';

// Private coordinate of this adapter. std owns the surrounding manifest.
const coordinate = Object.freeze({
  apiVersion: 'dsh-compat-spec.local/v1alpha1',
  kind: 'PluginDeclaration',
});
const extensionName = 'compat-declaration';

/** Rule for a caller-owned ManifestDefinitionCatalog.registerExtension(). */
export const declarationExtensionDefinition = Object.freeze({
  ...coordinate,
  validateMetadata(metadata) {
    if (metadata?.name !== extensionName) {
      throw new TypeError(`Expected extension metadata.name ${extensionName}`);
    }
  },
  validateSpec(value) {
    assertValidDeclaration(value);
    return value;
  },
});

/** Make a facet extension row. The caller supplies std-compatible JSON data. */
export function declarationExtension(value) {
  const spec = declarationExtensionDefinition.validateSpec(value);
  return { ...coordinate, metadata: { name: extensionName }, spec };
}
