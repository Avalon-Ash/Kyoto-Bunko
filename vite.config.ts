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

export default defineConfig({
  // Relative asset paths: the same build works at the GitHub Pages subpath and at a local root.
  base: './',
  plugins: [react(), tailwindcss(), entryPages()],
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
