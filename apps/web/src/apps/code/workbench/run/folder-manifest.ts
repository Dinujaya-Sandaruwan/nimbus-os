/** Deciding whether a folder is an extension Code can run. No imports, so tests stay light. */
import type { IExtensionManifest } from '@codingame/monaco-vscode-api/extensions';

/** Never part of what an extension loads at run time, and far too many files to read. */
const NOT_CARRIED = new Set(['.git', 'node_modules', '.vscode-test']);

export function isCarried(name: string): boolean {
  return !NOT_CARRIED.has(name);
}

export type ManifestResult =
  { manifest: IExtensionManifest; title: string; hasCode: boolean } | { problem: string };

export function readManifest(text: string): ManifestResult {
  let manifest: Partial<IExtensionManifest>;
  try {
    manifest = JSON.parse(text) as Partial<IExtensionManifest>;
  } catch {
    return { problem: "This folder's package.json isn't valid JSON." };
  }
  if (!manifest.name || !manifest.publisher || !manifest.engines?.vscode) {
    return { problem: "This folder isn't an extension: package.json has no engines.vscode." };
  }
  if (manifest.main && !manifest.browser) {
    return {
      problem: `${manifest.name} only has a "main" entry. Code runs in a browser, so it needs a "browser" entry too.`,
    };
  }
  return {
    manifest: manifest as IExtensionManifest,
    title: manifest.displayName ?? manifest.name,
    hasCode: Boolean(manifest.browser),
  };
}
