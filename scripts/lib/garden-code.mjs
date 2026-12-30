import {fileURLToPath} from 'node:url';
import {build} from 'vite';

/**
 * The garden's own code (src/studies/toji/ambience.js) as one text, for a page that is not the site. @param {'es'|'iife'} format iife: it is the global `Garden`.
 * @returns {Promise<string>}
 */
export async function gardenCode(format) {
  const made = await build({configFile: false, logLevel: 'error', build: {write: false, lib: {entry: fileURLToPath(new URL('../../src/studies/toji/ambience.js', import.meta.url)), formats: [format], name: 'Garden'}}});
  return /** @type {{output: {code: string}[]}[]} */ (made)[0].output[0].code;
}
