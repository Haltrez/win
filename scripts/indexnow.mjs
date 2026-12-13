#!/usr/bin/env node
/**
 * Submit URLs to IndexNow (Bing, Yandex, Seznam, Naver …; Bing also feeds ChatGPT search & DuckDuckGo).
 *
 *   node scripts/indexnow.mjs                 # every URL in the live sitemaps (discovered from /sitemap-index.xml)
 *   node scripts/indexnow.mjs /slots/x/y ...  # specific paths (e.g. this week's new pages)
 *   node scripts/indexnow.mjs --dry-run [...] # print the URLs that would be submitted; sends nothing
 *
 * The key file public/<key>.txt must be live on the site first (it is deployed with the site).
 */
import fs from 'node:fs';
import path from 'node:path';

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.scatterdrop.com').replace(/\/$/, '');
const host = new URL(SITE).host;
const keyFile = fs.readdirSync(path.join(process.cwd(), 'public')).find((f) => /^[0-9a-f]{32}\.txt$/.test(f));
if (!keyFile) throw new Error('No IndexNow key file (public/<32 hex>.txt) found');
const key = keyFile.replace('.txt', '');

async function text(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} → HTTP ${r.status}`);
  return r.text();
}
/** <loc> entries only – <image:loc> inside the slots sitemap is deliberately not matched. */
const locs = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());

async function sitemapUrls() {
  // The live index lists every split sitemap, including the per-language ones (/sitemap/es.xml, /sitemap/tr.xml)
  // that src/app/sitemap.ts adds per active locale – a hard-coded id list would miss them.
  const maps = locs(await text(`${SITE}/sitemap-index.xml`));
  if (!maps.length) throw new Error(`No sitemaps listed in ${SITE}/sitemap-index.xml`);
  const out = [];
  for (const sm of maps) out.push(...locs(await text(sm)));
  return out;
}

const argv = process.argv.slice(2);
const dryRun = argv.includes('--dry-run');
const args = argv.filter((a) => a !== '--dry-run');
const urls = args.length ? args.map((p) => (p.startsWith('http') ? p : SITE + p)) : await sitemapUrls();
if (dryRun) {
  for (const u of urls) console.log(u);
  console.log(`IndexNow dry run: ${urls.length} URLs for host ${host} – nothing sent`);
  process.exit(0);
}
for (let i = 0; i < urls.length; i += 10000) {
  const batch = urls.slice(i, i + 10000);
  const r = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host, key, keyLocation: `${SITE}/${keyFile}`, urlList: batch }),
  });
  console.log(`IndexNow: submitted ${batch.length} URLs → HTTP ${r.status} ${r.status === 200 || r.status === 202 ? '(accepted)' : await r.text()}`);
}
