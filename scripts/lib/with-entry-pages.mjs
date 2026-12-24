// Runs `use` with scripts/lib/entry-pages.ts loaded through Vite. The server stays open while `use` runs: the data loader
// imports the locale files only when asked (import.meta.glob).
import {createServer} from 'vite';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));

/**
 * @template T
 * @param {(load: (path: string) => Promise<any>) => T | Promise<T>} use
 */
export async function withModules(use) {
  const server = await createServer({root, configFile: false, appType: 'custom', logLevel: 'error',
    server: {middlewareMode: true, hmr: false, watch: null}, optimizeDeps: {noDiscovery: true}});
  try {
    return await use(path => server.ssrLoadModule(path));
  } finally {
    await server.close();
  }
}

/**
 * @template T
 * @param {(pages: typeof import('./entry-pages.ts')) => T | Promise<T>} use
 */
export const withEntryPages = use => withModules(async load => use(await load('/scripts/lib/entry-pages.ts')));
