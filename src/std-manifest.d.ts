import type { SupportedPluginDeclaration } from './index.js';

interface Coordinate {
  readonly apiVersion: 'dsh-compat-spec.local/v1alpha1';
  readonly kind: 'PluginDeclaration';
}

export declare const declarationExtensionDefinition: Coordinate & {
  readonly validateMetadata: (metadata: { readonly name: string }) => void;
  readonly validateSpec: (value: unknown) => SupportedPluginDeclaration;
};

/** The returned spec references the caller's declaration. */
export declare function declarationExtension(value: unknown): Coordinate & {
  metadata: { name: 'compat-declaration' };
  spec: SupportedPluginDeclaration;
};
