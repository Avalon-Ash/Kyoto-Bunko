import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import {readFileSync} from 'fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';
import {withEntryPages} from './scripts/lib/with-entry-pages.mjs';

/** index.html's loading page wears theme.css's colours before that file is here. A name set more than once is last set for the night, which every visit opens in. */
function themeColour(name: string) {
  const last = [...readFileSync(path.resolve(__dirname, 'src/theme.css'), 'utf8').matchAll(new RegExp(`${name}:([^;}]+)`, 'g'))].at(-1);
  if (!last) throw new Error(`theme.css has no ${name}`);
  return last[1];
}

/** The ward entry pages, sitemap and the home page's links to them (docs/adr/0047). */
function entryPages(): Plugin {
  // Once per run: the dev server transforms index.html on every load.
  let home: Promise<{url: string; noscript: string}> | undefined;
  return {
    name: 'entry-pages',
    transformIndexHtml: {
      order: 'pre',
      async handler(html, {filename}) {
        if (path.resolve(filename) !== path.resolve(__dirname, 'index.html')) return html;
        home ??= withEntryPages(({SITE_URL, noscriptLinks}) => ({url: SITE_URL, noscript: noscriptLinks()}));
        const {url, noscript} = await home;
        return html.replaceAll('%SITE_URL%', url).replace(/%(--[\w-]+)%/g, (_, name: string) => themeColour(name)).replace('</body>', `${noscript}\n  </body>`);
      },
    },
    async generateBundle() {
      const files = await withEntryPages(pages => pages.buildEntryFiles());
      for (const [fileName, source] of files) this.emitFile({type: 'asset', fileName, source});
    },
  };
}

/** The page's own style sheets go after the loading page, which is then painted without them (docs/adr/0061). They are still in before the page's code runs. */
function sheetsAfterOpening(): Plugin {
  return {
    name: 'sheets-after-opening',
    transformIndexHtml: {
      order: 'post',
      handler(html, {server}) {
        const sheets: string[] = [], root = '<div id="root" inert>';
        if (!html.includes(root)) return html;
        const rest = html.replace(/[ \t]*<link rel="stylesheet"[^>]*href="\.[^>]*>\r?\n/g, sheet => { sheets.push(sheet.trim()); return ''; });
        if (!server && (!sheets.length || html.split('</style>')[0].includes('assets/'))) throw new Error('The loading page would wait for a file.');
        return rest.replace(root, () => `${sheets.join('\n    ')}\n    ${root}`);
      },
    },
  };
}

export default defineConfig({
  // Relative asset paths: the same build works at the GitHub Pages subpath and at a local root.
  base: './',
  plugins: [react(), tailwindcss(), entryPages(), sheetsAfterOpening()],
  build: {
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, 'index.html'),
        toji: path.resolve(__dirname, 'toji-study/index.html'),
      },
    },
  },
  server: {
    // Set DISABLE_HMR=true to stop file watching from reloading the page while agents edit files.
    hmr: process.env.DISABLE_HMR !== 'true',
    // Tens of thousands of pictures of tests, and the other checkouts of this repo: watching them held every server, and npm test with a dozen of them, up for half a minute.
    // The checkouts by their full path: one of them serving itself has .claude in its own.
    watch: {ignored: ['**/.shots/**', `${path.resolve(__dirname, '.claude').replaceAll('\\', '/')}/**`]},
  },
});
