import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';
import {withEntryPages} from './scripts/lib/with-entry-pages.mjs';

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
        return html.replaceAll('%SITE_URL%', url).replace('</body>', `${noscript}\n  </body>`);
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
      handler(html) {
        const sheets: string[] = [], root = '<div id="root" inert>';
        if (!html.includes(root)) return html;
        return html.replace(/[ \t]*<link rel="stylesheet"[^>]*href="\.[^>]*>\r?\n/g, sheet => { sheets.push(sheet.trim()); return ''; })
          .replace(root, () => `${sheets.join('\n    ')}\n    ${root}`);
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
  },
});
