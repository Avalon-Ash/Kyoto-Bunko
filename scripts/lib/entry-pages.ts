// One static entry page per ward and language, built from the data (docs/adr/0047). No browser code runs on them.
// Loaded through Vite (runnerImport) by vite.config.ts and scripts/entry-pages.test.mjs: the data loader needs import.meta.glob.
import indexHtml from '../../index.html?raw';
import themeCss from '../../src/theme.css?raw';
import { loadSpotsByWard, TYPES, TYPE_KEYS, WARD_DESCS, WARD_NAMES } from '../../src/data/index';
import { getSpotLocation } from '../../src/data/municipalities';
import { TAG_REGISTRY } from '../../src/data/tags';
import { writeAddress } from '../../src/lib/page-address';
import { WARD_KEY_LIST } from '../../src/lib/ward-keys';
import type { FlatSpot, Lang, WardKey } from '../../src/types';

/** The GitHub Pages address (.github/workflows/deploy.yml). index.html writes it as %SITE_URL%. */
export const SITE_URL = 'https://avalon-ash.github.io/Kyoto-Bunko/';

/** 'W_KITA' → 'kita': the page's folder and its preview picture's name (public/og/<slug>.jpg). */
export const wardSlug = (ward: WardKey) => ward.replace(/^W_/, '').toLowerCase();
/** The page's folder under the site root. */
export const pagePath = (ward: WardKey, lang: Lang) => `${lang === 'ja' ? 'ja/' : ''}${wardSlug(ward)}/`;

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_MAX_BYTES = 200 * 1024;
const LANGS: Lang[] = ['zh', 'ja'];
const HTML_LANG: Record<Lang, string> = { zh: 'zh-Hant', ja: 'ja' };
/** Tags whose places a page names on their own lines (ids in TAG_REGISTRY). */
const HONOUR_TAGS = ['世界遺產', '國寶'];

/** The site's name, icons and font links are index.html's own. */
const SITE_NAME = indexHtml.match(/<title>(.*?)<\/title>/)![1];
const iconLinks = (up: string) => indexHtml.match(/<link rel="(?:icon|apple-touch-icon|manifest)"[^>]*>|<meta name="apple-mobile-web-app-title"[^>]*>/g)!.join('\n').replaceAll('href="/', `href="${up}`);
// index.html's own waits behind its loading page; these pages have none.
const FONT_LINKS = indexHtml.match(/<link [^>]*fonts\.g[^>]*>/g)!.join('\n').replace(/ media="print"(?: on\w+="[^"]*")+/, '');

const TEXT = {
  zh: {
    sep: '、', stop: '。', colon: '：', other: '日本語', home: '首頁', open: (w: string) => `打開${w}的文箱`,
    title: (w: string) => `京都${w}收錄地點｜${SITE_NAME}`,
    count: (w: string, n: number, types: string) => `京都${w}這一卷收錄 ${n} 處地點：${types}。`,
    typeCount: (name: string, n: number) => `${name} ${n} 處`,
    nearby: (n: number, cities: string) => `其中 ${n} 處位於鄰近市町（${cities}）。`,
    tagged: (label: string) => `${label}（依收錄標籤）`,
    image: (w: string) => `${w}的蒔繪文箱`, others: '其他各區',
  },
  ja: {
    sep: '、', stop: '。', colon: '：', other: '中文', home: 'ホーム', open: (w: string) => `${w}の文箱を開く`,
    title: (w: string) => `京都・${w}の収録スポット｜${SITE_NAME}`,
    count: (w: string, n: number, types: string) => `京都・${w}の巻には ${n} か所を収録しています：${types}。`,
    typeCount: (name: string, n: number) => `${name} ${n} か所`,
    nearby: (n: number, cities: string) => `うち ${n} か所は近隣の市（${cities}）にあります。`,
    tagged: (label: string) => `${label}（収録タグによる）`,
    image: (w: string) => `${w}の蒔絵文箱`, others: 'ほかの区',
  },
};

const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

/** `up` leads from a page's folder back to the site root, so the links work at the Pages subpath and at a local root. */
const wardLinks = (up: string, lang: Lang, except?: WardKey) => WARD_KEY_LIST.filter(w => w !== except)
  .map(w => `<li><a href="${up}${pagePath(w, lang)}" lang="${HTML_LANG[lang]}">${esc(WARD_NAMES[w][lang])}</a></li>`).join('');

/** The home page's links for crawlers that run no script. */
export const noscriptLinks = () => `<noscript>${LANGS.map(lang => `<ul>${wardLinks('./', lang)}</ul>`).join('')}</noscript>`;

// Raw CSS is inlined outside Vite's URL transform. Keep public assets relative to each locale's depth.
const style = (up: string) => `${themeCss.replaceAll('url("/', `url("${up}`)}
html{background-image:var(--washi-sheet)}
body{margin:0;font:17px/1.8 var(--font-serif)}
main,header{max-width:56rem;margin:auto;padding:0 1.25rem}
header{display:flex;justify-content:space-between;padding-block:1rem;border-bottom:1px solid var(--entry-line)}
a{color:var(--washi-gold);text-underline-offset:.2em}
header a{display:inline-block;padding:.4rem 0}
h1,h2{font-family:var(--title-font);color:var(--washi-gold);font-weight:600;line-height:1.4}
h1{font-size:2.4rem;margin:1.5rem 0 0}
h2{font-size:1.2rem;margin:2rem 0 .6rem;border-bottom:1px solid var(--entry-line)}
.tagline{margin:0;color:var(--entry-muted)}
img{display:block;width:100%;height:auto;border-radius:4px}
.open{display:block;width:fit-content;margin:1.25rem auto;padding:.7rem 2rem;border-radius:4px;background:var(--hira-gold);color:var(--entry-paper);text-decoration:none;font-weight:500}
a:focus-visible{outline:2px solid var(--entry-ink);outline-offset:3px}
ul{list-style:none;margin:0;padding:0}
.spots{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,15rem),1fr));gap:.15rem 1.5rem}
nav ul{display:flex;flex-wrap:wrap;gap:.25rem 1.25rem;padding-bottom:2rem}
nav a{display:inline-block;padding:.4rem 0}`;

function renderPage(ward: WardKey, lang: Lang, spots: FlatSpot[]) {
  const t = TEXT[lang], name = WARD_NAMES[ward][lang], path = pagePath(ward, lang);
  const up = '../'.repeat(path.split('/').length - 1);
  const url = SITE_URL + path, image = `og/${wardSlug(ward)}.jpg`;
  const groups = TYPE_KEYS.map(id => ({ label: TYPES[id].name[lang], spots: spots.filter(s => s.typeId === id) })).filter(g => g.spots.length);
  const nearby = spots.map(s => getSpotLocation(s)).filter(l => l.isNearby);
  const intro = t.count(name, spots.length, groups.map(g => t.typeCount(g.label, g.spots.length)).join(t.sep))
    + (nearby.length ? t.nearby(nearby.length, [...new Set(nearby.map(l => l.city[lang]))].join(t.sep)) : '');
  const honours = HONOUR_TAGS.map(tag => {
    const names = spots.filter(s => s.tagIds?.includes(tag)).map(s => s.name);
    return names.length ? `<p>${esc(t.tagged(TAG_REGISTRY[tag].label[lang]) + t.colon + names.join(t.sep) + t.stop)}</p>` : '';
  }).join('');
  const title = t.title(name), description = `${WARD_DESCS[ward][lang]}${t.stop}${intro}`;
  const app = up + writeAddress('', { ward, volume: null, lang, season: null });
  const meta = (key: string, value: string | number, attr = 'property') => `<meta ${attr}="${key}" content="${esc(String(value))}">`;

  return `<!doctype html>
<html lang="${HTML_LANG[lang]}" data-theme="dark">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<title>${esc(title)}</title>
${meta('description', description, 'name')}
<link rel="canonical" href="${url}">
${LANGS.map(l => `<link rel="alternate" hreflang="${HTML_LANG[l]}" href="${SITE_URL}${pagePath(ward, l)}">`).join('\n')}
<link rel="alternate" hreflang="x-default" href="${SITE_URL}${pagePath(ward, 'zh')}">
${iconLinks(up)}
${meta('og:type', 'website')}
${meta('og:site_name', SITE_NAME)}
${meta('og:title', title)}
${meta('og:description', description)}
${meta('og:url', url)}
${meta('og:image', SITE_URL + image)}
${meta('og:image:width', OG_SIZE.width)}
${meta('og:image:height', OG_SIZE.height)}
${meta('twitter:card', 'summary_large_image', 'name')}
${FONT_LINKS}
<style>
${style(up)}
</style>
</head>
<body>
<header><a href="${up}${writeAddress('', { ward: null, volume: null, lang, season: null })}">${esc(SITE_NAME)}・${t.home}</a><a href="${up}${pagePath(ward, lang === 'zh' ? 'ja' : 'zh')}" lang="${HTML_LANG[lang === 'zh' ? 'ja' : 'zh']}">${t.other}</a></header>
<main>
<h1>${esc(name)}</h1>
<p class="tagline">${esc(WARD_DESCS[ward][lang])}</p>
<p>${esc(intro)}</p>
${honours}
<a class="open" href="${esc(app)}">${esc(t.open(name))}</a>
<img src="${up}${image}" width="${OG_SIZE.width}" height="${OG_SIZE.height}" alt="${esc(t.image(name))}">
${groups.map(g => `<section><h2>${esc(g.label)}（${g.spots.length}）</h2><ul class="spots">${g.spots.map(s => {
    const place = getSpotLocation(s);
    return `<li data-spot="${s.id}">${esc(s.name)}${place.isNearby ? `（${esc(place.city[lang])}）` : ''}</li>`;
  }).join('')}</ul></section>`).join('\n')}
<nav><h2>${t.others}</h2><ul>${wardLinks(up, lang, ward)}</ul></nav>
</main>
</body>
</html>
`;
}

/** Every file the entry pages add to the build, by path under the site root. */
export async function buildEntryFiles() {
  const files = new Map<string, string>();
  for (const lang of LANGS) {
    for (const ward of WARD_KEY_LIST) {
      const spots = await loadSpotsByWard(ward, lang);
      // The loader answers [] on a failed locale: an empty page must not ship.
      if (!spots.length) throw new Error(`no spots for ${ward} ${lang}`);
      files.set(`${pagePath(ward, lang)}index.html`, renderPage(ward, lang, spots));
    }
  }
  const urls = ['', ...WARD_KEY_LIST.flatMap(w => LANGS.map(l => pagePath(w, l)))];
  files.set('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(path => `<url><loc>${SITE_URL}${path}</loc></url>`).join('\n')}
</urlset>
`);
  return files;
}

export { WARD_KEY_LIST };
