#!/usr/bin/env node
/**
 * Content QA gate – runs before every build (npm run build).
 * Fails the build on errors; prints warnings for editorial follow-up.
 *  - required fields / value ranges / controlled vocab
 *  - unique slugs and unique <title> patterns
 *  - demo URLs must be on the provider's allowlisted official demo domains
 *  - related / tryNext slugs must exist; provider must exist
 *  - Markdown links to /slots/<provider>/<slug> in reviews and guides must point to an existing slot (warning)
 *  - review length + near-duplicate detection (anti-thin/anti-spam)
 *  - banned promotional language ("guaranteed", "risk-free", ...)
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve('content');
const errors = [];
const warnings = [];
const err = (m) => errors.push(m);
const warn = (m) => warnings.push(m);

const providers = JSON.parse(fs.readFileSync(path.join(ROOT, 'providers.json'), 'utf8'));
const pmap = new Map(providers.map((p) => [p.slug, p]));
const slots = [];
for (const prov of fs.readdirSync(path.join(ROOT, 'slots'))) {
  const dir = path.join(ROOT, 'slots', prov);
  if (!fs.statSync(dir).isDirectory()) continue;
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    try {
      const s = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      s.__file = `slots/${prov}/${f}`;
      if (s.provider !== prov) err(`${s.__file}: provider "${s.provider}" does not match folder "${prov}"`);
      if (`${s.slug}.json` !== f) err(`${s.__file}: slug "${s.slug}" does not match filename`);
      slots.push(s);
    } catch (e) { err(`slots/${prov}/${f}: invalid JSON – ${e.message}`); }
  }
}

const VOL = ['low', 'medium-low', 'medium', 'medium-high', 'high', 'very-high'];
const BANNED = /\b(guaranteed?|risk[- ]free|sure win|can'?t lose|always wins?|easy money|get rich)\b/i;
const slugSet = new Set();
const titles = new Set();
const shingles = [];

const shingle = (t) => { const w = t.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean); const s = new Set(); for (let i = 0; i < w.length - 4; i++) s.add(w.slice(i, i + 5).join(' ')); return s; };
const jaccard = (a, b) => { let i = 0; for (const x of a) if (b.has(x)) i++; return i / (a.size + b.size - i || 1); };

for (const s of slots) {
  const at = s.__file;
  for (const k of ['slug', 'name', 'provider', 'mechanics', 'themes', 'features', 'review', 'pros', 'cons', 'updatedAt', 'author'])
    if (s[k] === undefined || s[k] === null || s[k] === '') err(`${at}: missing ${k}`);
  if (!('rtp' in s)) err(`${at}: rtp must be present (use null when not published)`);
  if (slugSet.has(s.slug)) err(`${at}: duplicate slug "${s.slug}" (slugs must be globally unique for comparisons/related links)`);
  slugSet.add(s.slug);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s.slug)) err(`${at}: slug must be kebab-case`);
  const p = pmap.get(s.provider);
  if (!p) err(`${at}: unknown provider ${s.provider}`);
  if (s.rtp !== null && (typeof s.rtp !== 'number' || s.rtp < 80 || s.rtp > 99.9)) err(`${at}: rtp out of range (${s.rtp})`);
  if (s.rtpSource === 'third-party' && s.verified) err(`${at}: third-party RTP must not be marked verified`);
  // volatility / maxWin / releaseDate may be null when the provider doesn't publish them – never guess.
  if (s.volatility !== null && !VOL.includes(s.volatility)) err(`${at}: invalid volatility ${s.volatility} (use null if unpublished)`);
  if (s.maxWin !== null && !(s.maxWin > 0)) err(`${at}: maxWin must be > 0 or null`);
  if (s.releaseDate !== null && !/^\d{4}-\d{2}-\d{2}$/.test(s.releaseDate)) err(`${at}: releaseDate must be YYYY-MM-DD or null`);
  for (const k of ['volatility', 'maxWin', 'releaseDate']) if (!(k in s)) err(`${at}: ${k} must be present (null if unpublished)`);
  if (s.image && !/^https?:/.test(s.image) && !fs.existsSync(path.join('public', s.image))) err(`${at}: image ${s.image} not found in public/`);
  if (!s.image) warn(`${at}: no thumbnail`);
  if (s.demoUrl) {
    try {
      const host = new URL(s.demoUrl).hostname;
      if (new URL(s.demoUrl).protocol !== 'https:') err(`${at}: demoUrl must be https`);
      if (!p?.demoDomains.some((d) => host === d || host.endsWith('.' + d))) err(`${at}: demoUrl host ${host} is not an allowlisted official demo domain for ${s.provider}`);
    } catch { err(`${at}: demoUrl is not a valid URL`); }
  }
  if (s.demoLink) {
    try {
      const u = new URL(s.demoLink);
      if (u.protocol !== 'https:') err(`${at}: demoLink must be https`);
      if (!p?.demoDomains.some((d) => u.hostname === d || u.hostname.endsWith('.' + d))) err(`${at}: demoLink host ${u.hostname} is not an official domain for ${s.provider}`);
    } catch { err(`${at}: demoLink is not a valid URL`); }
  }
  // Search wording rule for slots added from 16 Nov 2026 (owner rule): the review must use the words players search.
  if ((s.addedAt || '') >= '2026-11-16') {
    const r = (s.review || '').toLowerCase();
    const first = r.split(/(?<=[.!?])\s/)[0] || '';
    // The name must start inside the first sentence (names with dots such as "St. Patrick's" would otherwise split it).
    const at0 = r.indexOf(s.name.toLowerCase());
    if (at0 === -1 || at0 > first.length) err(`${at}: review's first sentence must name the game ("${s.name}")`);
    if (!/\bslot\b/.test(r)) err(`${at}: review must call it a slot (e.g. "${s.name} slot")`);
    if (!/\b(demo|free play|play free|for free)\b/.test(r)) err(`${at}: review must mention the free demo`);
  }
  const words = (s.review || '').split(/\s+/).length;
  if (words < 40) err(`${at}: review too short (${words} words)`);
  else if (words < 55) warn(`${at}: review is ${words} words – aim for 55+ (short, player-voice reviews are the house style)`);
  const allText = [s.review, ...(s.pros || []), ...(s.cons || []), ...(s.features || []).map((f) => f.description)].join(' ');
  if (BANNED.test(allText)) err(`${at}: contains prohibited promotional language: "${allText.match(BANNED)[0]}"`);
  if (!s.verified) warn(`${at}: data not yet verified against provider game sheet`);
  const title = `${s.name}|${s.provider}`;
  if (titles.has(title)) err(`${at}: duplicate title`);
  titles.add(title);
  shingles.push([at, shingle(s.review || '')]);
}
// Editorial `related` picks and curated "Try next" picks (second rail on the English slot page): every slug must exist,
// never the slot itself, no duplicates (a repeated slug would card the same slot twice in the rail).
const checkSlugList = (s, field) => {
  if (s[field] === undefined) return;
  if (!Array.isArray(s[field])) { err(`${s.__file}: ${field} must be an array of slot slugs`); return; }
  const seen = new Set();
  for (const r of s[field]) {
    if (!slugSet.has(r)) err(`${s.__file}: ${field} slot "${r}" not found`);
    else if (r === s.slug) err(`${s.__file}: ${field} must not include the slot itself`);
    else if (seen.has(r)) err(`${s.__file}: ${field} lists "${r}" twice`);
    seen.add(r);
  }
};
for (const s of slots) { checkSlugList(s, 'related'); checkSlugList(s, 'tryNext'); }

// Markdown links to slot pages inside reviews and guide bodies render as plain <a href> (marked, no custom renderer), so a
// renamed or deleted slug would 404 silently. Warning only: editorial follow-up, not a build blocker.
const pageSet = new Set(slots.map((s) => `${s.provider}/${s.slug}`));
// Segments are "anything up to a delimiter" on purpose: a link with upper case or underscores is a real link that 404s.
const MD_SLOT_LINK = /\]\(\/slots\/([^\/)#?\s"]+)\/([^\/)#?\s"]+)\/?(?=[)#?\s"])/g;
let mdLinks = 0, mdBroken = 0;
const checkMdLinks = (text, at) => {
  for (const m of text.matchAll(MD_SLOT_LINK)) {
    if (m[1] === 'a-z') continue; // /slots/a-z/<letter> index pages, not slot pages
    mdLinks++;
    if (!pageSet.has(`${m[1]}/${m[2]}`)) { mdBroken++; warn(`${at}: Markdown link to /slots/${m[1]}/${m[2]} – no such slot page`); }
  }
};
for (const s of slots) checkMdLinks(s.review || '', s.__file);
// Localized reviews (content/i18n/<lang>/slots/**/*.json, field `review`) go through marked as well.
const walkJson = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walkJson(path.join(d, e.name)) : e.name.endsWith('.json') ? [path.join(d, e.name)] : []));
const I18N = path.join(ROOT, 'i18n');
for (const lang of fs.existsSync(I18N) ? fs.readdirSync(I18N) : []) {
  const dir = path.join(I18N, lang, 'slots');
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) continue;
  for (const f of walkJson(dir)) {
    const at = path.relative(ROOT, f).split(path.sep).join('/');
    try { const t = JSON.parse(fs.readFileSync(f, 'utf8')); checkMdLinks(typeof t.review === 'string' ? t.review : '', at); }
    catch (e) { err(`${at}: invalid JSON – ${e.message}`); }
  }
}

for (let i = 0; i < shingles.length; i++)
  for (let j = i + 1; j < shingles.length; j++) {
    const sim = jaccard(shingles[i][1], shingles[j][1]);
    if (sim > 0.35) err(`Near-duplicate reviews (${(sim * 100).toFixed(0)}%): ${shingles[i][0]} ↔ ${shingles[j][0]}`);
  }

// Casinos
const casinos = JSON.parse(fs.readFileSync(path.join(ROOT, 'casinos.json'), 'utf8'));
// Same rule as geoAllowed() in src/lib/geo-match.ts: '!CC' / '!CC-RR' win, then '*' or the country/region must be listed.
const geoAllowed = (geos, country, regionKey) => {
  if (geos.includes(`!${country}`) || (regionKey && geos.includes(`!${regionKey}`))) return false;
  return geos.includes('*') || geos.includes(country) || Boolean(regionKey && geos.includes(regionKey));
};
// Markets with special advertising rules (docs/COMPLIANCE.md): a paid placement there needs an explicit owner decision.
const SPECIAL_MARKETS = new Set(['CA-ON', 'GB', 'DE', 'NL']);
const RANK_KEY = /^(default|[A-Z]{2}(-[A-Z]{2,3})?)$/;
const rankByKey = new Map(); // rank key → [{ slug, v }] over all casinos, for the cross-casino checks after the loop
for (const c of casinos) {
  if (!c.terms) err(`casinos/${c.slug}: significant terms are required`);
  if (!c.licenses?.length) err(`casinos/${c.slug}: at least one licence required`);
  if (!c.links?.default) err(`casinos/${c.slug}: links.default required`);
  if (BANNED.test(JSON.stringify(c.bonus))) err(`casinos/${c.slug}: prohibited language in bonus text`);
  if (c.placeholder) warn(`casinos/${c.slug}: PLACEHOLDER partner – replace with a real licensed operator before launch`);
  // A provider slug missing from providers.json is not a build error, but the casino never appears on that provider's pages.
  for (const p of c.providers || []) if (!pmap.has(p)) warn(`casinos/${c.slug}: provider "${p}" is not in providers.json (no slot/provider pages list this casino for it)`);
  // Per-country placement: `rank` keys are "default", "CC" or "CC-RR"; values finite numbers >= 1 (lower = higher).
  if (c.rank !== undefined) {
    if (!c.rank || typeof c.rank !== 'object' || Array.isArray(c.rank)) err(`casinos/${c.slug}: rank must be an object of geo key → number`);
    else {
      const geos = c.geos || [];
      for (const [k, v] of Object.entries(c.rank)) {
        const okKey = RANK_KEY.test(k), okVal = typeof v === 'number' && Number.isFinite(v) && v >= 1;
        if (!okKey) err(`casinos/${c.slug}: rank key "${k}" must be "default", "CC" or "CC-RR" (upper case, e.g. "TR", "CA-ON")`);
        if (!okVal) err(`casinos/${c.slug}: rank.${k} must be a finite number >= 1 (got ${JSON.stringify(v)})`);
        if (okKey && okVal) { if (!rankByKey.has(k)) rankByKey.set(k, []); rankByKey.get(k).push({ slug: c.slug, v }); }
        if (k === 'default' || !okKey) continue;
        const country = k.split('-')[0];
        // A country key also reaches visitors from any listed region of that country (rankFor: "CA-ON" → "CA" → default).
        const effective = k.includes('-')
          ? geoAllowed(geos, country, k)
          : geoAllowed(geos, country, '') || geos.some((g) => g.startsWith(`${country}-`) && geoAllowed(geos, country, g));
        if (!effective) warn(`casinos/${c.slug}: rank.${k} has no effect – this casino's geos do not allow ${k}`);
      }
      // Once per special market: some key resolves there through rankFor's chain (exact key → country → default) and the
      // casino is allowed there – a bare `default` or `CA` rank places the casino in GB or CA-ON just as an explicit key would.
      for (const m of SPECIAL_MARKETS) {
        const cc = m.split('-')[0];
        const via = [m, cc, 'default'].find((x) => typeof c.rank[x] === 'number');
        if (via && geoAllowed(geos, cc, m.includes('-') ? m : '')) warn(`casinos/${c.slug}: rank.${via} applies in ${m}, which has special advertising rules (docs/COMPLIANCE.md); confirm the placement is allowed there`);
      }
    }
  }
}
// Cross-casino rank checks (orderCasinos in src/lib/geo-match.ts): every ranked casino is listed above every unranked one,
// so the lowest number for a key is #1 there even when it is 2, and equal numbers keep the rating order.
for (const [k, entries] of rankByKey) {
  entries.sort((a, b) => a.v - b.v); // stable: file order kept between equal values
  const low = entries[0];
  if (low.v !== 1) warn(`rank.${k}: lowest value across casinos is ${low.v} (${low.slug}) – ranked casinos are always listed above unranked ones, so ${low.slug} is #1 for ${k}; use 1, or also rank the casinos that should sit above it`);
  for (let i = 1; i < entries.length; i++)
    if (entries[i].v === entries[i - 1].v) warn(`rank.${k}=${entries[i].v} on ${entries[i - 1].slug} and ${entries[i].slug} – ties keep rating order; give them different numbers`);
}

// Comparisons
for (const [a, b] of JSON.parse(fs.readFileSync(path.join(ROOT, 'comparisons.json'), 'utf8')))
  for (const x of [a, b]) if (!slugSet.has(x)) err(`comparisons.json: unknown slot ${x}`);

// Guides
for (const f of fs.readdirSync(path.join(ROOT, 'guides')).filter((f) => f.endsWith('.md'))) {
  const t = fs.readFileSync(path.join(ROOT, 'guides', f), 'utf8');
  if (!/^---[\s\S]*?title:[\s\S]*?description:[\s\S]*?---/.test(t)) err(`guides/${f}: frontmatter needs title and description`);
  const body = t.replace(/^---[\s\S]*?---/, '');
  if (BANNED.test(body.replace(/no (guide|strategy)[^.]*guarantee[^.]*\./gi, ''))) warn(`guides/${f}: check wording – "${body.match(BANNED)[0]}"`);
  checkMdLinks(body, `guides/${f}`);
}

// Streamer clips: never published without a permission record; sourced wins need sources.
for (const c of JSON.parse(fs.readFileSync('content/clips.json', 'utf8'))) {
  const at = `clips.json ${c.id}`;
  const embedOk = c.basis === 'embed' && c.platform === 'youtube' && /^\d{4}-\d{2}-\d{2}$/.test(c.embedChecked || '');
  const permOk = c.basis === 'permission' && c.permission?.granted === true && c.permission.by && c.permission.on && c.permission.how;
  if (!embedOk && !permOk) err(`${at}: needs basis "embed" (YouTube only, with embedChecked date) or basis "permission" with a full permission record`);
  if (!['youtube', 'twitch'].includes(c.platform) || !/^[\w-]{5,80}$/.test(c.videoId || '')) err(`${at}: platform must be youtube/twitch with a valid videoId`);
  if (!c.streamer || !/^https:\/\//.test(c.channelUrl || '')) err(`${at}: streamer name and https channelUrl are required for the credit`);
}
for (const w of JSON.parse(fs.readFileSync('content/big-wins.json', 'utf8'))) {
  if (!w.sources?.length || w.sources.some((x) => !/^https:\/\//.test(x.url))) err(`big-wins.json ${w.id}: every win needs at least one https source`);
}
const verbose = process.argv.includes('--verbose');
console.log(`Content check: ${slots.length} slots, ${providers.length} providers, ${casinos.length} casinos`);
console.log(`Markdown slot links: ${mdLinks} in reviews (English and localized) and guides, ${mdBroken} point to a missing slot page`);
if (warnings.length) {
  console.log(`⚠ ${warnings.length} warnings${verbose ? '' : ' (run with --verbose to list)'}`);
  if (verbose) warnings.forEach((w) => console.log('  - ' + w));
}
if (errors.length) {
  console.error(`✖ ${errors.length} errors:`);
  errors.forEach((e) => console.error('  - ' + e));
  process.exit(1);
}
console.log('✔ No blocking errors');
