import { registerHooks } from 'node:module';

// For isolated ESM experiments. The caller supplies host-resolved module URLs.
export function registerScopedToolsShim({ importerURLs, adapterURL }) {
  function fileHref(value) {
    const url = new URL(value);
    if (url.protocol !== 'file:') throw new TypeError('Expected a file URL');
    return url.href;
  }
  if (!Array.isArray(importerURLs) || !importerURLs.length) {
    throw new TypeError('Expected at least one importer URL');
  }
  const importers = new Set(importerURLs.map(fileHref));
  const adapter = fileHref(adapterURL);
  if (importers.has(adapter)) throw new TypeError('Adapter cannot be an importer');
  return registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === '@deepseek-ai/dsh-tools' && importers.has(context.parentURL) && context.conditions.includes('import')) {
        return { url: adapter, format: 'module', shortCircuit: true };
      }
      return nextResolve(specifier, context);
    },
  });
}
