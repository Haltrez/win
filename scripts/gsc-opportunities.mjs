#!/usr/bin/env node
/**
 * Search Console export → opportunities report + deepen-queue refill (works without API access).
 *
 *   npm run gsc                                # report from the newest .gsc/<YYYY-MM-DD>/ folder → stdout + .gsc/report-<date>.md
 *   npm run gsc -- path/to/export.zip          # a Performance-report zip, a folder with its CSVs, or one CSV
 *   npm run gsc -- --write-queue [--dry-run]   # refill "## Next" in content/deepen-queue.md from Pages.csv impressions
 *   npm run gsc -- --tr-candidates             # most-shown slot pages that have no Turkish translation yet
 *
 * Flags: --as-of YYYY-MM-DD   --min-pos 8  --max-pos 20  --min-impressions 20   --page1-max 8
 *        --max-query-pos 30   --min-query-impressions 5   --limit 50 (rows printed per section)
 *        --queue-size 60  --queue-file content/deepen-queue.md  --report <path>  --self-test
 *
 * Columns are matched by position (key, clicks, impressions, CTR, position), so localised headers are fine. Tables are
 * recognised by shape (URLs → Pages, dates → Dates) and by file-name hints (Queries/Sorgular/Consultas …).
 * Reads content/ only. Never writes slot JSON or slot-descriptions.json; --write-queue touches only the "## Next"
 * section of the queue file. Details and the owner how-to: docs/GSC.md.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.scatterdrop.com').replace(/\/$/, '');
const LOCALES = ['es', 'pt', 'de', 'sv', 'tr']; // src/lib/i18n.ts
const PLACEHOLDER = '(then the most-visited slot pages not done yet)';
const DEEP_WORDS = 300; // a review this long counts as already deepened (docs/WEEKLY-AGENT.md step 3a)
const LAUNCH_DATE = '2026-11-09'; // slots without addedAt belong to the launch batch (src/lib/updates.ts)

// ---------------------------------------------------------------- CLI
const BOOL = new Set(['write-queue', 'dry-run', 'tr-candidates', 'self-test', 'help', 'h']);
/** --flag value | --flag=value | boolean flags; a value flag whose next token is missing or is another flag throws. */
function parseArgv(argv) {
  const flags = {}, positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { positional.push(a); continue; }
    const eq = a.indexOf('=');
    const k = eq > 0 ? a.slice(2, eq) : a.slice(2);
    if (eq > 0) flags[k] = a.slice(eq + 1);
    else if (BOOL.has(k)) flags[k] = true;
    else { const v = argv[i + 1]; if (v === undefined || v.startsWith('--')) throw new Error(`--${k} needs a value`); flags[k] = v; i++; }
  }
  return { flags, positional };
}
function fail(msg) { console.error('✖ ' + msg); process.exit(1); }
let flags = {}, positional = [];
try { ({ flags, positional } = parseArgv(process.argv.slice(2))); } catch (e) { fail(e.message); }
if (flags.help || flags.h) {
  console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0].replace(/^#!.*\n\/\*\*\n/, '').replace(/^ \* ?/gm, ''));
  process.exit(0);
}
const num = (k, d) => { if (flags[k] === undefined) return d; const n = Number(flags[k]); if (!Number.isFinite(n)) fail(`--${k} needs a number`); return n; };
const OPT = {
  minPos: num('min-pos', 8), maxPos: num('max-pos', 20), minImpr: num('min-impressions', 20), page1Max: num('page1-max', 8),
  maxQueryPos: num('max-query-pos', 30), minQueryImpr: num('min-query-impressions', 5),
  limit: num('limit', 50), queueSize: num('queue-size', 60),
  queueFile: path.resolve(ROOT, flags['queue-file'] || 'content/deepen-queue.md'),
  asOf: flags['as-of'] ? String(flags['as-of']) : null,
  report: flags.report ? path.resolve(String(flags.report)) : null,
  writeQueue: !!flags['write-queue'], dryRun: !!flags['dry-run'], trCandidates: !!flags['tr-candidates'], selfTest: !!flags['self-test'],
};
/** YYYY-MM-DD that is a real calendar date ("2026-02-30" and "2026-13-01" are not). */
const validDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
if (OPT.asOf && !/^\d{4}-\d{2}-\d{2}$/.test(OPT.asOf)) fail('--as-of must be YYYY-MM-DD');
if (OPT.asOf && !validDate(OPT.asOf)) fail('--as-of is not a valid date');

// ---------------------------------------------------------------- input: zip / folder / csv
const dateIn = (s) => { const m = String(s).match(/\d{4}-\d{2}-\d{2}/g); return m ? m[m.length - 1] : null; };

function resolveInput(arg) {
  if (arg) { const p = path.resolve(arg); if (!fs.existsSync(p)) fail(`Input not found: ${p}`); return p; }
  const dir = path.join(ROOT, '.gsc');
  const entries = fs.existsSync(dir)
    ? fs.readdirSync(dir, { withFileTypes: true })
        .filter((e) => e.isDirectory() || /\.zip$/i.test(e.name))
        .map((e) => ({ p: path.join(dir, e.name), date: dateIn(e.name) || '', mtime: fs.statSync(path.join(dir, e.name)).mtimeMs }))
    : [];
  if (!entries.length) fail('No export found. Unzip a Search Console Performance export into .gsc/<YYYY-MM-DD>/ (or pass a zip, folder or CSV path). See docs/GSC.md.');
  entries.sort((a, b) => b.date.localeCompare(a.date) || b.mtime - a.mtime);
  return entries[0].p;
}

/** Minimal zip reader: central directory → local headers; methods 0 (stored) and 8 (deflate). */
function readZip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('not a zip file (no end-of-central-directory record)');
  const count = buf.readUInt16LE(eocd + 10);
  const cdOffset = buf.readUInt32LE(eocd + 16);
  if (count === 0xffff || cdOffset === 0xffffffff) throw new Error('zip64 archives are not supported – unzip it first');
  const files = [];
  let p = cdOffset;
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('corrupt zip: bad central directory entry');
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20);
    const usize = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28), extraLen = buf.readUInt16LE(p + 30), commentLen = buf.readUInt16LE(p + 32);
    const localOff = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString('utf8');
    p += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith('/')) continue;
    if (buf.readUInt32LE(localOff) !== 0x04034b50) throw new Error(`corrupt zip: bad local header for ${name}`);
    const start = localOff + 30 + buf.readUInt16LE(localOff + 26) + buf.readUInt16LE(localOff + 28);
    const data = buf.subarray(start, start + csize);
    let out;
    if (method === 0) out = data;
    else if (method === 8) out = zlib.inflateRawSync(data);
    else throw new Error(`unsupported zip compression method ${method} for ${name}`);
    if (usize && out.length !== usize) throw new Error(`corrupt zip: size mismatch for ${name}`);
    files.push({ name, data: out });
  }
  return files;
}

function loadFiles(input) {
  if (fs.statSync(input).isDirectory()) {
    return fs.readdirSync(input).filter((f) => /\.csv$/i.test(f)).sort().map((f) => ({ name: f, buf: fs.readFileSync(path.join(input, f)) }));
  }
  if (/\.zip$/i.test(input)) return readZip(fs.readFileSync(input)).filter((f) => /\.csv$/i.test(f.name)).map((f) => ({ name: path.basename(f.name), buf: f.data }));
  return [{ name: path.basename(input), buf: fs.readFileSync(input) }];
}

function decode(buf) {
  if (buf[0] === 0xff && buf[1] === 0xfe) return buf.subarray(2).toString('utf16le');
  if (buf[0] === 0xfe && buf[1] === 0xff) return Buffer.from(buf.subarray(2)).swap16().toString('utf16le');
  const t = buf.toString('utf8');
  return t.charCodeAt(0) === 0xfeff ? t.slice(1) : t; // UTF-8 BOM
}

/** RFC-4180-ish: quotes, doubled quotes, CRLF, newlines inside quotes; delimiter sniffed from the first line. */
function parseCsv(text) {
  const first = text.split(/\r?\n/, 1)[0] || '';
  const delim = (first.match(/,/g) || []).length ? ',' : (first.match(/;/g) || []).length ? ';' : first.includes('\t') ? '\t' : ',';
  const rows = [];
  let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === delim) { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += ch;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim())).map((r) => r.map((c) => c.trim()));
}

// ---------------------------------------------------------------- numbers (locale tolerant)
/** "12.34" | "12,34" | "1.234,56" | "1,234.56" | "4.17%" | "%4,17" → number (percent sign stripped, not scaled). */
function parseDec(s) {
  let t = String(s ?? '').replace(/[%\s<> ]/g, '');
  if (!t || !/\d/.test(t)) return NaN;
  const dots = (t.match(/\./g) || []).length, commas = (t.match(/,/g) || []).length;
  if (dots && commas) t = t.lastIndexOf('.') > t.lastIndexOf(',') ? t.replace(/,/g, '') : t.replace(/\./g, '').replace(',', '.');
  else if (commas > 1) t = t.replace(/,/g, '');
  else if (commas === 1) t = t.replace(',', '.');
  else if (dots > 1) t = t.replace(/\./g, '');
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}
/** Integer columns (clicks, impressions): every grouping separator goes – "1,234" and "1.234" are both 1234. */
const parseCount = (s) => { const d = String(s ?? '').replace(/\D/g, ''); return d ? Number(d) : NaN; };
/** CTR as a fraction: "4.17%" → 0.0417; a bare "0.0417" (no sign, ≤ 1) is kept as is. */
const parsePct = (s) => { const n = parseDec(s); return Number.isFinite(n) ? (/%/.test(String(s)) || n > 1 ? n / 100 : n) : NaN; };

// ---------------------------------------------------------------- table recognition
const HINTS = [ // en, tr, es, de, lv, pl, ru, fr, it, pt
  ['pages', /page|sayfa|p[aá]gin|seiten|lapas|stron|страниц/i],
  ['queries', /quer|sorgu|consult|anfrage|vaic|richiest|zapyt|requ[êe]t|запрос/i],
  ['countries', /countr|[üu]lke|pa[ií]s|pays|paes|l[äa]nder|valst|kraj|стран/i],
  ['devices', /device|cihaz|dispositiv|appareil|ger[äa]t|ier[īi]c|urz[aą]dz|устройств/i],
  ['appearance', /appear|g[öo]r[üu]n[üu]m|aparien|darstell|aspetto|wygl|вид/i],
  ['dates', /^dates?$|^datas?$|^tarih|^fecha|^datum|^dat[ay]$|^дат/i],
  ['filters', /filt/i],
];
const DEVICE_WORDS = /^(desktop|mobile|tablet|masa[üu]st[üu]|mobil\b|escritorio|m[óo]vil|ordenador|computer|smartphone|dators|mobilais|plan[šs]et)/i;
/** Compare date mode with a third column per metric (current, previous, difference) – en/tr/es header words. */
const DIFF_WORDS = /difference|fark|diferencia/i;
const METRICS = ['clicks', 'impressions', 'ctr', 'position'];

/** Throws for a multi-period export it cannot read safely (the caller turns that into a clear failure). */
function classify(rows, filename) {
  const base = filename.replace(/\.csv$/i, '');
  const hint = (HINTS.find(([, re]) => re.test(base)) || [null])[0];
  const head = rows[0] || [];
  const body = rows.slice(1);
  const numericCols = (idx) => body.length > 0 && body.slice(0, 25).every((r) => idx.every((i) => Number.isFinite(parseDec(r[i]))));
  const numericCount = head.slice(1).filter((_, i) => numericCols([i + 1])).length;
  const range = (n) => Array.from({ length: n }, (_, i) => i + 1);
  let layout = null;
  if (head.length === 13 && DIFF_WORDS.test(head.join(' ')) && numericCols(range(12))) layout = { clicks: 1, impressions: 4, ctr: 7, position: 10, compare: true }; // current, previous, difference per metric
  else if (head.length === 9 && !DIFF_WORDS.test(head.join(' ')) && numericCols(range(8))) layout = { clicks: 1, impressions: 3, ctr: 5, position: 7, compare: true }; // current, previous per metric
  else if (numericCount > 5) throw new Error('compare-mode export not understood – re-export with a plain date range');
  else if (head.length >= 5 && numericCols([1, 2, 3, 4])) layout = { clicks: 1, impressions: 2, ctr: 3, position: 4, compare: false };
  if (!layout) return { kind: hint === 'filters' ? 'filters' : 'other', hint, head, body, layout };
  layout.headers = Object.fromEntries(METRICS.map((m) => [m, head[layout[m]]]));
  const share = (re) => body.filter((r) => re.test(r[0])).length / body.length;
  let kind;
  if (share(/^(https?:\/\/|\/)/i) >= 0.5) kind = 'pages';
  else if (share(/^\d{4}-\d{2}-\d{2}/) >= 0.5) kind = 'dates';
  else if (hint && !['filters', 'pages'].includes(hint)) kind = hint; // a "dates" name wins over a non-ISO date format
  else if (body.length <= 4 && share(DEVICE_WORDS) === 1) kind = 'devices';
  else kind = 'unknown'; // promoted to queries by the caller only when it is the sole unrecognised table
  return { kind, hint, head, body, layout };
}
const layoutLabel = (l) => (!l ? '–' : !l.compare ? 'clicks, impressions, CTR, position' : `compare mode (current period): ${METRICS.map((m) => `${m} ← "${l.headers[m]}"`).join(', ')}`);

function metric(r, layout) {
  const clicks = parseCount(r[layout.clicks]) || 0;
  const impressions = parseCount(r[layout.impressions]) || 0;
  const ctrExport = parsePct(r[layout.ctr]);
  const position = parseDec(r[layout.position]);
  return { key: r[0], clicks, impressions, ctrExport, position: Number.isFinite(position) ? position : NaN };
}

// ---------------------------------------------------------------- URL → content mapping (automation.md §4.3)
function normPath(raw) {
  let s = String(raw ?? '').trim();
  if (!s) return null;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(s)) s = 'https://' + s;
  let u;
  try { u = new URL(s); } catch { try { u = new URL(s, SITE); } catch { return null; } }
  let p = u.pathname;
  try { p = decodeURIComponent(p); } catch { /* keep raw */ }
  p = p.replace(/\/{2,}/g, '/').replace(/\/+$/, '').toLowerCase();
  return p || '/';
}

let CONTENT;
function mapPath(p0) {
  let p = p0, m;
  if (p === '/') return { kind: 'core', key: '/', label: 'home (code page)' };
  if ((m = p.match(/^\/slot\/([^/]+)\/([^/]+)$/))) p = `/slots/${m[1]}/${m[2]}`; // legacy 301 (next.config.ts)
  else if ((m = p.match(/^\/provider\/([^/]+)$/))) p = `/providers/${m[1]}`;
  else if ((m = p.match(/^\/category\/([^/]+)$/))) p = `/best/${m[1]}`;
  if (p === '/compare' || p.startsWith('/compare/')) return { kind: 'ignore', key: p, label: 'compare (noindex)' };
  if (/^\/(go|api)\//.test(p) || p === '/favorites' || p === '/random') return { kind: 'ignore', key: p, label: 'disallowed route' };
  if (/^\/slots\/a-z\/[^/]+$/.test(p)) return { kind: 'core', key: p, label: 'A–Z index (code page)' };
  if ((m = p.match(/^\/slots\/([^/]+)\/([^/]+)$/))) return slotEntry(m[1], m[2], null);
  if ((m = p.match(/^\/slots\/([^/]+)$/))) return providerEntry(m[1]); // 308 → /providers/<p>
  if ((m = p.match(/^\/([a-z]{2})\/slots\/([^/]+)\/([^/]+)$/)) && LOCALES.includes(m[1])) return slotEntry(m[2], m[3], m[1]);
  if ((m = p.match(/^\/([a-z]{2})(?:\/([^/]+))?$/)) && LOCALES.includes(m[1])) return { kind: 'locale-list', key: p, lang: m[1], label: `/${m[1]} list page` };
  if ((m = p.match(/^\/guides\/([^/]+)$/))) return { kind: 'guide', key: p, slug: m[1], file: `content/guides/${m[1]}.md`, exists: CONTENT.guides.has(m[1]) };
  if ((m = p.match(/^\/best\/([^/]+)$/))) return { kind: 'category', key: p, slug: m[1], label: 'category (code)' };
  if ((m = p.match(/^\/providers\/([^/]+)$/))) return providerEntry(m[1]);
  return { kind: 'core', key: p, label: 'code page' };
}
function slotEntry(provider, slug, lang) {
  const id = `${provider}/${slug}`;
  const e = { kind: lang ? 'slot-translation' : 'slot', key: lang ? `/${lang}/slots/${id}` : `/slots/${id}`, id, provider, slug, lang, file: `content/slots/${id}.json`, exists: CONTENT.slots.has(id) };
  if (lang) { e.trFile = `content/i18n/${lang}/slots/${id}.json`; e.trExists = fs.existsSync(path.join(ROOT, e.trFile)); }
  return e;
}
function providerEntry(slug) {
  return { kind: 'provider', key: `/providers/${slug}`, slug, file: 'content/providers.json', exists: CONTENT.providers.has(slug) };
}
function fileLabel(e) {
  const miss = (ok) => (ok ? '' : 'MISSING ');
  switch (e.kind) {
    case 'slot': return miss(e.exists) + e.file;
    case 'slot-translation': return `${miss(e.trExists)}${e.trFile} + ${miss(e.exists)}${e.file}`;
    case 'guide': return miss(e.exists) + e.file;
    case 'provider': return `${miss(e.exists)}content/providers.json#${e.slug}`;
    case 'category': return 'src/lib/categories.ts (code)';
    case 'locale-list': return 'src/lib/i18n-lists.ts (code)';
    case 'ignore': return e.label;
    default: return e.label || 'code page';
  }
}

// ---------------------------------------------------------------- content index (read-only)
const wordCount = (t) => (typeof t === 'string' && t.trim() ? t.trim().split(/\s+/).length : 0);
function loadContent() {
  const slots = new Map();
  const slotsDir = path.join(ROOT, 'content', 'slots');
  for (const prov of fs.readdirSync(slotsDir)) {
    const d = path.join(slotsDir, prov);
    if (!fs.statSync(d).isDirectory()) continue;
    for (const f of fs.readdirSync(d)) {
      if (!f.endsWith('.json')) continue;
      const s = JSON.parse(fs.readFileSync(path.join(d, f), 'utf8'));
      const slug = f.replace(/\.json$/, '');
      slots.set(`${prov}/${slug}`, {
        provider: prov, slug, name: s.name || slug, words: wordCount(s.review), addedAt: s.addedAt || LAUNCH_DATE,
        rtp: s.rtp ?? null, maxWin: s.maxWin ?? null,
        tr: fs.existsSync(path.join(ROOT, 'content/i18n/tr/slots', prov, f)), es: fs.existsSync(path.join(ROOT, 'content/i18n/es/slots', prov, f)),
      });
    }
  }
  const providers = new Map(JSON.parse(fs.readFileSync(path.join(ROOT, 'content/providers.json'), 'utf8')).map((p) => [p.slug, p.name]));
  const guides = new Map();
  for (const f of fs.readdirSync(path.join(ROOT, 'content', 'guides'))) {
    if (!f.endsWith('.md')) continue;
    const m = fs.readFileSync(path.join(ROOT, 'content', 'guides', f), 'utf8').match(/^title:\s*["']?(.+?)["']?\s*$/m);
    guides.set(f.replace(/\.md$/, ''), m ? m[1] : f);
  }
  const descriptions = new Set(Object.keys(JSON.parse(fs.readFileSync(path.join(ROOT, 'content/slot-descriptions.json'), 'utf8'))));
  return { slots, providers, guides, descriptions };
}

// ---------------------------------------------------------------- query → page matching
const fold = (s) => String(s ?? '').toLowerCase().replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[’'`´]/g, ' ').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
const MODIFIERS = [
  // English
  'slot', 'slots', 'slot machine', 'slot game', 'demo', 'demos', 'free', 'free play', 'play free', 'play', 'gratis', 'rtp', 'max win', 'bonus buy', 'free spins', 'review', 'reviews', 'online', 'casino', 'how to play', 'big win',
  // Turkish (folded: ü→u, ı→i, ş→s, ç→c, ğ→g)
  'oyna', 'ucretsiz', 'bedava', 'slotu', 'slotlari', 'slot oyunu', 'slot oyunlari', 'oyunu', 'oyun', 'deneme', 'inceleme', 'taktik', 'taktikleri', 'hile', 'hilesi', 'nasil oynanir', 'demo oyna', 'gercek para',
  // Spanish
  'tragamonedas', 'tragaperras', 'jugar', 'resena', 'opiniones', 'giros gratis', 'juego', 'maquina', 'en linea', 'probar', 'demo gratis',
].map(fold).filter(Boolean).sort((a, b) => b.length - a.length);
const MOD_RE = new RegExp(`(?<=\\s)(?:${MODIFIERS.map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?=\\s)`, 'g');
function stripModifiers(folded) {
  let s = ` ${folded} `, prev;
  do { prev = s; s = s.replace(MOD_RE, ' ').replace(/\s+/g, ' '); } while (s !== prev);
  return s.trim();
}
const STOP = new Set(['of', 'the', 'and', 'a', 'an', 'in', 'on', 'de', 'la', 'el', 'y', 've', 'n', 'ile']);
/** Words that say nothing about which guide a query wants (guides are matched on the remaining, distinctive words). */
const GENERIC = new Set([...STOP, 'what', 'is', 'how', 'to', 'do', 'does', 'for', 'slots', 'slot', 'game', 'games', 'guide', 'online', 'casino', 'best', 'mean', 'means', 'meaning', 'work', 'works', 'you', 'your', 'can', 'should', 'which', 'are', 'it', 'vs', 'with', 'ne', 'nedir', 'nasil', 'que', 'es', 'como', 'i', 'my', 'explained']);
let CANDS = [], EXACT = new Map(), GUIDES = [];
function buildCandidates(content) {
  const add = (raw, kind, url, strip = true) => { const f = fold(raw); const n = strip ? stripModifiers(f) || f : f; if (n) CANDS.push({ norm: n, kind, url }); };
  for (const [id, s] of content.slots) { add(s.name, 'slot', `/slots/${id}`); add(s.slug.replace(/-/g, ' '), 'slot', `/slots/${id}`); }
  for (const [slug, name] of content.providers) { add(name, 'provider', `/providers/${slug}`); add(slug.replace(/-/g, ' '), 'provider', `/providers/${slug}`); }
  for (const [slug, title] of content.guides) {
    add(title, 'guide', `/guides/${slug}`, false); add(slug.replace(/-/g, ' '), 'guide', `/guides/${slug}`, false);
    const slugTokens = new Set(slug.replace(/-/g, ' ').split(' ').filter((t) => t && !GENERIC.has(t)));
    GUIDES.push({ kind: 'guide', url: `/guides/${slug}`, slugTokens, tokens: new Set([...slugTokens, ...fold(title).split(' ').filter((t) => t && !GENERIC.has(t))]) });
  }
  for (const c of CANDS) if (!EXACT.has(c.norm)) EXACT.set(c.norm, c);
}
/** exact name → name inside the query → query inside one name (several = series) → all name words present → guide by distinctive words → null (gap). */
function matchQuery(query) {
  const f = fold(query);
  const n = stripModifiers(f) || f;
  if (!n) return null;
  if (EXACT.has(n)) return EXACT.get(n);
  const padded = ` ${n} `;
  let best = null;
  for (const c of CANDS) if (c.norm.length >= 4 && padded.includes(` ${c.norm} `) && (!best || c.norm.length > best.norm.length)) best = c; // page name inside the query
  if (best) return best;
  if (n.length >= 4) {
    const seen = new Set(), hits = [];
    for (const c of CANDS) if (c.kind === 'slot' && !seen.has(c.url) && ` ${c.norm} `.includes(padded)) { seen.add(c.url); hits.push(c); } // query is part of a slot name
    if (hits.length === 1) return hits[0];
    if (hits.length > 1) { hits.sort((a, b) => a.norm.length - b.norm.length || a.url.localeCompare(b.url)); return { ...hits[0], kind: `series of ${hits.length}` }; }
  }
  const qt = new Set(n.split(' ').filter((t) => !STOP.has(t)));
  let bestN = 0;
  for (const c of CANDS) {
    if (c.kind === 'guide') continue;
    const ct = c.norm.split(' ').filter((t) => !STOP.has(t));
    if (ct.length >= 2 && ct.every((t) => qt.has(t)) && (ct.length > bestN || (ct.length === bestN && c.norm.length < best.norm.length))) { best = c; bestN = ct.length; } // all name words present, any order
  }
  if (best) return best;
  const gt = [...new Set(f.split(' ').filter((t) => t && !GENERIC.has(t)))]; // guides: modifiers like rtp / free spins ARE the topic, so use the unstripped query
  let score = 0;
  if (gt.length) for (const g of GUIDES) { // every distinctive query word must be in the guide; prefer the guide whose slug the query covers best
    if (!gt.every((t) => g.tokens.has(t))) continue;
    const sc = gt.filter((t) => g.slugTokens.has(t)).length / Math.max(1, g.slugTokens.size) + gt.length / (10 * g.tokens.size);
    if (sc > score) { best = g; score = sc; }
  }
  return best;
}

// ---------------------------------------------------------------- deepen queue (content/deepen-queue.md)
const QUEUE_KEY = /^([a-z0-9-]+\/[a-z0-9-]+)(?:\s+[–—-]\s+\d{4}-\d{2}-\d{2})?\s*$/; // Done lines: "p/s" or "p/s – YYYY-MM-DD"
const NEXT_KEY = /^([a-z0-9-]+\/[a-z0-9-]+)\b/; // Next lines may carry an owner note after the key; the key still counts
function parseQueue(file) {
  if (!fs.existsSync(file)) fail(`Queue file not found: ${file}`);
  const text = fs.readFileSync(file, 'utf8');
  const nl = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(nl);
  const nextIdx = lines.findIndex((l) => /^## Next\s*$/.test(l));
  if (nextIdx < 0) fail(`${file}: no "## Next" heading`);
  let doneIdx = lines.findIndex((l, i) => i > nextIdx && /^## Done\b/.test(l));
  if (doneIdx < 0) doneIdx = lines.length;
  const nextLines = lines.slice(nextIdx + 1, doneIdx);
  const nextKeys = nextLines.map((l) => (l.match(NEXT_KEY) || [])[1]).filter(Boolean);
  for (const l of nextLines) if (l.trim() && l.trim() !== PLACEHOLDER && !NEXT_KEY.test(l)) console.error(`⚠ ${rel(file)}: "## Next" line is not a provider/slug entry and is kept as is: ${JSON.stringify(l)}`);
  const done = new Set();
  let inDone = false;
  for (const l of lines) {
    if (/^#{1,6}\s/.test(l)) { inDone = /^## Done\b/.test(l); continue; } // both formats: bare lines under dated headings, and "p/s – YYYY-MM-DD"
    if (inDone) { const m = l.match(QUEUE_KEY); if (m) done.add(m[1]); }
  }
  return { file, text, nl, lines, nextIdx, doneIdx, nextLines, nextKeys, done };
}

// ---------------------------------------------------------------- dates
const shiftDays = (iso, days) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
/** Day clamped to the target month's length: 2027-08-31 − 6 months = 2027-02-28 (not 03-03). */
const shiftMonths = (iso, months) => {
  const d = new Date(`${iso}T00:00:00Z`);
  const day = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + months);
  d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return d.toISOString().slice(0, 10);
};

// ---------------------------------------------------------------- formatting
const pct = (x) => (Number.isFinite(x) ? `${(x * 100).toFixed(1)}%` : '–');
const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : '–');
/** Export cells can hold newlines and other control characters (quoted CSV) – keep every value on one line. */
const oneLine = (s) => String(s).replace(/\s*[\u0000-\u001f\u007f]+\s*/g, ' ');
const md = (s) => oneLine(s).replace(/\|/g, '\\|');
const rel = (p) => { const r = path.relative(ROOT, p); return r && !r.startsWith('..') ? r : p; };
function table(headers, rows) {
  if (!rows.length) return '_none_\n';
  return [`| ${headers.join(' | ')} |`, `|${headers.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.map(md).join(' | ')} |`)].join('\n') + '\n';
}
const more = (n) => (n > OPT.limit ? `_… ${n - OPT.limit} more rows not printed (raise --limit)._\n` : '');

// ---------------------------------------------------------------- main
CONTENT = loadContent();
buildCandidates(CONTENT);

if (OPT.selfTest) {
  const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) fail(`self-test ${what}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`); };
  eq(parsePct('4.17%'), 0.0417, 'pct en'); eq(parsePct('%4,17'), 0.0417, 'pct tr'); eq(parsePct('0,5 %'), 0.005, 'pct space');
  eq(parseCount('1,234'), 1234, 'count comma'); eq(parseCount('1.234'), 1234, 'count dot'); eq(parseCount('"7"'), 7, 'count quoted');
  eq(parseDec('12.34'), 12.34, 'dec'); eq(parseDec('12,34'), 12.34, 'dec comma'); eq(parseDec('1.234,56'), 1234.56, 'dec eu'); eq(parseDec('1,234.56'), 1234.56, 'dec us');
  eq(normPath('https://www.scatterdrop.com/slots/Pragmatic-Play/Gates-of-Olympus/?utm=x#top'), '/slots/pragmatic-play/gates-of-olympus', 'normPath');
  eq(mapPath('/slot/pragmatic-play/gates-of-olympus').key, '/slots/pragmatic-play/gates-of-olympus', 'legacy slot');
  eq(mapPath('/provider/wazdan').key, '/providers/wazdan', 'legacy provider'); eq(mapPath('/slots/wazdan').key, '/providers/wazdan', '308 provider');
  eq(mapPath('/category/high-rtp-slots').kind, 'category', 'legacy category'); eq(mapPath('/compare/a-vs-b').kind, 'ignore', 'compare');
  eq(mapPath('/tr/slots/pragmatic-play/gates-of-olympus').kind, 'slot-translation', 'tr slot'); eq(mapPath('/tr/ucretsiz-slot-oyunlari').kind, 'locale-list', 'tr list');
  eq(stripModifiers(fold('Gates of Olympus demo oyna ücretsiz')), 'gates of olympus', 'tr modifiers');
  eq(stripModifiers(fold('tragamonedas Sweet Bonanza gratis')), 'sweet bonanza', 'es modifiers');
  eq(matchQuery('gates of olympus 1000 demo')?.url, '/slots/pragmatic-play/gates-of-olympus-1000', 'match exact');
  eq(matchQuery('sweet bonanza oyna')?.url, '/slots/pragmatic-play/sweet-bonanza', 'match tr');
  eq(matchQuery('pragmatic play slots')?.url, '/providers/pragmatic-play', 'match provider');
  eq(matchQuery('what is rtp in slots')?.url, '/guides/rtp-explained', 'match guide');
  eq(matchQuery('big bass')?.kind.startsWith('series of'), true, 'series');
  eq(matchQuery('zzz quux nothing'), null, 'gap');
  // review fixes: argv values, date validity, month clamp, one-line cells, compare layouts, unknown tables
  const throws = (fn) => { try { fn(); return null; } catch (e) { return e.message; } };
  eq(parseArgv(['--limit', '5', 'x', '--dry-run', '--min-pos=9']), { flags: { limit: '5', 'dry-run': true, 'min-pos': '9' }, positional: ['x'] }, 'argv');
  eq(throws(() => parseArgv(['--limit'])), '--limit needs a value', 'argv missing value');
  eq(throws(() => parseArgv(['--as-of', '--dry-run'])), '--as-of needs a value', 'argv flag as value');
  eq([validDate('2026-12-13'), validDate('2026-02-30'), validDate('2026-13-01'), validDate('2026-1-5'), validDate(null)], [true, false, false, false, false], 'validDate');
  eq([shiftMonths('2027-08-31', -6), shiftMonths('2028-03-31', -1), shiftMonths('2026-12-13', -6)], ['2027-02-28', '2028-02-29', '2026-06-13'], 'shiftMonths clamp');
  eq(md('a\r\nb | c\u0000d'), 'a b \\| c d', 'md one line');
  const h13 = ['Top pages', 'Last 28 days Clicks', 'Previous 28 days Clicks', 'Clicks Difference', 'Last 28 days Impressions', 'Previous 28 days Impressions', 'Impressions Difference', 'Last 28 days CTR', 'Previous 28 days CTR', 'CTR Difference', 'Last 28 days Position', 'Previous 28 days Position', 'Position Difference'];
  const r13 = ['/slots/a/b', '50', '60', '-10', '1000', '1200', '-200', '5%', '5%', '0%', '9.5', '11.2', '-1.7'];
  const c13 = classify([h13, r13], 'Pages.csv');
  eq([c13.kind, c13.layout.clicks, c13.layout.impressions, c13.layout.ctr, c13.layout.position, c13.layout.headers.position], ['pages', 1, 4, 7, 10, 'Last 28 days Position'], 'compare 13 columns');
  const c9 = classify([['Top pages', 'Clicks L28', 'Clicks P28', 'Impr L28', 'Impr P28', 'CTR L28', 'CTR P28', 'Pos L28', 'Pos P28'], ['/slots/a/b', '50', '60', '1000', '1200', '5%', '5%', '9.5', '11.2']], 'Pages.csv');
  eq([c9.layout.clicks, c9.layout.impressions, c9.layout.ctr, c9.layout.position, c9.layout.compare], [1, 3, 5, 7, true], 'compare 9 columns');
  eq(/compare-mode export not understood/.test(throws(() => classify([h13.slice(0, 11), r13.slice(0, 11)], 'Pages.csv')) || ''), true, 'compare refused (11 columns)');
  eq(/compare-mode export not understood/.test(throws(() => classify([[...h13.slice(0, 8), 'Clicks Difference'], r13.slice(0, 9)], 'Pages.csv')) || ''), true, 'compare refused (9 columns with Difference)');
  eq(classify([['Query', 'Clicks', 'Impressions', 'CTR', 'Position'], ['foo bar', '1', '2', '50%', '3']], 'Mystery.csv').kind, 'unknown', 'unknown table');
  eq(classify([['Tarih', 'Tıklamalar', 'Gösterimler', 'TO', 'Konum'], ['13.12.2026', '1', '10', '10%', '5']], 'Tarihler.csv').kind, 'dates', 'dates hint wins over non-ISO dates');
  eq(['Pays', 'Appareils', 'Requêtes', 'Paesi', 'Dispositivi', 'Query', 'Países', 'Dispositivos', 'Consultas', 'Datas'].map((n) => classify([['x', 'a', 'b', 'c', 'd'], ['Foo', '1', '10', '10%', '5']], `${n}.csv`).kind),
    ['countries', 'devices', 'queries', 'countries', 'devices', 'queries', 'countries', 'devices', 'queries', 'dates'], 'fr/it/pt hints');
  console.log('✔ self-test passed');
  process.exit(0);
}

const input = resolveInput(positional[0]);
const files = loadFiles(input);
if (!files.length) fail(`No CSV files in ${input}`);

const tables = files.map((f) => {
  const rows = parseCsv(decode(f.buf));
  try { return { name: f.name, rows, ...classify(rows, f.name) }; } catch (e) { return fail(`${f.name}: ${e.message}`); }
});
const byKind = (k) => tables.filter((t) => t.kind === k);
const unknown = byKind('unknown');
if (unknown.length === 1 && !byKind('queries').length) unknown[0].kind = 'queries'; // a single unrecognised 5-column table (e.g. one exported Queries CSV) is the queries table

// as-of date: --as-of → export folder/zip name → Filters.csv → Dates.csv → today (the only Date.now()); invalid dates fall through
let asOf = OPT.asOf, asOfSource = '--as-of';
if (!asOf) { const d = dateIn(input); asOf = validDate(d) ? d : null; asOfSource = 'export name'; }
if (!asOf) { const ds = [...byKind('filters'), ...byKind('other')].flatMap((t) => t.rows.flat()).map(dateIn).filter(validDate).sort(); asOf = ds[ds.length - 1] || null; asOfSource = 'Filters.csv'; }
if (!asOf) { const ds = byKind('dates').flatMap((t) => t.body.map((r) => dateIn(r[0]))).filter(validDate).sort(); asOf = ds[ds.length - 1] || null; asOfSource = 'Dates.csv'; }
if (!asOf) { asOf = new Date().toISOString().slice(0, 10); asOfSource = 'today (no date in the export name, Filters.csv or Dates.csv – pass --as-of)'; }

// Pages: normalise + merge duplicates (sum clicks/impressions, impression-weighted position)
const pages = new Map();
let pageRows = 0, unparsable = 0;
for (const t of byKind('pages')) for (const r of t.body) {
  const m = metric(r, t.layout);
  const p = normPath(m.key);
  if (!p) { unparsable++; continue; }
  pageRows++;
  const e = mapPath(p);
  const w = Math.max(m.impressions, 1);
  const cur = pages.get(e.key) || { key: e.key, entry: e, clicks: 0, impressions: 0, posW: 0, weight: 0, raw: 0, sources: new Set() };
  cur.clicks += m.clicks; cur.impressions += m.impressions; cur.raw++; cur.sources.add(m.key);
  if (Number.isFinite(m.position)) { cur.posW += m.position * w; cur.weight += w; }
  pages.set(e.key, cur);
}
for (const p of pages.values()) { p.position = p.weight ? p.posW / p.weight : NaN; p.ctr = p.impressions ? p.clicks / p.impressions : 0; }
const merged = pageRows - pages.size;
const capped = tables.filter((t) => t.layout && t.body.length >= 1000).map((t) => t.name);

// Queries: merge case/whitespace duplicates
const queries = new Map();
for (const t of byKind('queries')) for (const r of t.body) {
  const m = metric(r, t.layout);
  const k = m.key.toLowerCase().replace(/\s+/g, ' ').trim();
  if (!k) continue;
  const w = Math.max(m.impressions, 1);
  const cur = queries.get(k) || { key: m.key, clicks: 0, impressions: 0, posW: 0, weight: 0 };
  cur.clicks += m.clicks; cur.impressions += m.impressions;
  if (Number.isFinite(m.position)) { cur.posW += m.position * w; cur.weight += w; }
  queries.set(k, cur);
}
for (const q of queries.values()) { q.position = q.weight ? q.posW / q.weight : NaN; q.ctr = q.impressions ? q.clicks / q.impressions : 0; }

const queue = parseQueue(OPT.queueFile);
const slotPages = () => [...pages.values()].filter((p) => p.entry.kind === 'slot').sort((a, b) => b.impressions - a.impressions || b.clicks - a.clicks || a.key.localeCompare(b.key));

// ---------------------------------------------------------------- mode: --write-queue / --dry-run
if (OPT.writeQueue || OPT.dryRun) {
  if (!byKind('pages').length) fail('No Pages table in this export – the deepen queue is ordered by page impressions.');
  const drop = { missing: 0, done: 0, deep: 0, inNext: 0 };
  const list = [];
  for (const p of slotPages()) {
    const s = CONTENT.slots.get(p.entry.id);
    if (!s) { drop.missing++; continue; }
    if (queue.done.has(p.entry.id)) { drop.done++; continue; }
    if (s.words >= DEEP_WORDS) { drop.deep++; continue; }
    if (queue.nextKeys.includes(p.entry.id)) { drop.inNext++; continue; }
    list.push({ id: p.entry.id, impressions: p.impressions, clicks: p.clicks, position: p.position, words: s.words });
  }
  const room = Math.max(0, OPT.queueSize - queue.nextKeys.length);
  const add = list.slice(0, room);
  console.log(`Deepen queue refill${OPT.dryRun ? ' (dry run)' : ''} – ${rel(queue.file)} from ${rel(input)} (as of ${asOf})`);
  console.log(`"Next" holds ${queue.nextKeys.length} entries; room for ${room} more (--queue-size ${OPT.queueSize}). ${queue.done.size} entries in Done.`);
  console.log(`Candidates: ${slotPages().length} slot pages in the export → ${list.length} eligible after excluding ${drop.done} already Done, ${drop.deep} reviews ≥ ${DEEP_WORDS} words, ${drop.inNext} already in Next, ${drop.missing} URLs without a slot file.`);
  if (list.length > room) console.log(`${list.length - room} eligible slots left out because the queue is full (raise --queue-size).`);
  console.log(`${OPT.dryRun ? 'Would add' : 'Adding'} ${add.length}:`);
  for (const c of add) console.log(`  ${oneLine(c.id).padEnd(48)} impr ${String(c.impressions).padStart(6)}  clicks ${String(c.clicks).padStart(5)}  pos ${f1(c.position).padStart(5)}  words ${c.words}`);
  if (!OPT.dryRun) {
    const kept = queue.nextLines.filter((l) => l.trim() && l.trim() !== PLACEHOLDER);
    const section = [...kept, ...add.map((c) => c.id), PLACEHOLDER, ''];
    const out = [...queue.lines.slice(0, queue.nextIdx + 1), ...section, ...queue.lines.slice(queue.doneIdx)].join(queue.nl);
    if (out === queue.text) console.log(`No change: ${rel(queue.file)} already up to date.`);
    else { fs.writeFileSync(queue.file, out); console.log(`Wrote ${rel(queue.file)} ("## Next" now has ${kept.filter((l) => NEXT_KEY.test(l)).length + add.length} entries; Done sections untouched).`); }
  }
  process.exit(0);
}

// ---------------------------------------------------------------- mode: --tr-candidates
if (OPT.trCandidates) {
  if (!byKind('pages').length) fail('No Pages table in this export.');
  let haveTr = 0, missing = 0;
  const list = [];
  for (const p of slotPages()) {
    const s = CONTENT.slots.get(p.entry.id);
    if (!s) { missing++; continue; }
    if (s.tr) { haveTr++; continue; }
    list.push({ id: p.entry.id, ...p, words: s.words });
  }
  console.log(`Turkish page candidates – slot pages by impressions without content/i18n/tr/slots/<provider>/<slug>.json (${rel(input)}, as of ${asOf})`);
  console.log(`${list.length} candidates; excluded ${haveTr} that already have a Turkish page and ${missing} URLs without a slot file. Showing ${Math.min(list.length, OPT.queueSize)} (--queue-size).`);
  for (const c of list.slice(0, OPT.queueSize)) console.log(`  ${oneLine(c.id).padEnd(48)} impr ${String(c.impressions).padStart(6)}  clicks ${String(c.clicks).padStart(5)}  pos ${f1(c.position).padStart(5)}  review ${c.words}w${c.words >= DEEP_WORDS ? ' (deep)' : ''}`);
  process.exit(0);
}

// ---------------------------------------------------------------- report
const out = [];
out.push(`# Search Console opportunities – ${asOf}`, '');
out.push(`Source: \`${rel(input)}\` · as-of date from ${asOfSource}.`);
out.push(`Thresholds: striking distance position ${OPT.minPos}–${OPT.maxPos} with ≥ ${OPT.minImpr} impressions; page-1 = position ≤ ${OPT.page1Max}; queries position ${OPT.minPos}–${OPT.maxQueryPos} with ≥ ${OPT.minQueryImpr} impressions.`, '');
out.push('## Files', '');
out.push(table(['File', 'Recognised as', 'Rows', 'Layout'], tables.map((t) => [t.name, t.kind + (t.hint && t.hint !== t.kind ? ` (name hint: ${t.hint})` : ''), t.body.length, layoutLabel(t.layout)])));
if (byKind('pages').length) out.push(`Pages: ${pageRows} rows → ${pages.size} unique URLs after normalisation (${merged} duplicates merged: query strings, case, trailing slash, legacy paths)${unparsable ? `; ${unparsable} rows were not URLs` : ''}.`);
else out.push('**No Pages table found** – sections (a), (b), (e), (f) need Pages.csv.');
if (byKind('unknown').length) out.push(`⚠ ${byKind('unknown').map((t) => t.name).join(', ')}: not recognised (rows are neither URLs nor dates and the file name is not a known Pages/Queries/Countries/Devices/Dates word) – left out of every section. If it is a Search Console table, add the word to HINTS in scripts/gsc-opportunities.mjs.`);
if (capped.length) out.push(`⚠ ${capped.join(', ')}: 1,000 rows = the Search Console export cap. Low-traffic rows are missing, so every "absent" or "0 impressions" below is a lower bound, not a fact. Export again with a page filter (e.g. "Page contains /slots/wazdan/") to see the long tail.`);
out.push('');

const hasContent = (e) => !(['slot', 'slot-translation', 'guide', 'provider'].includes(e.kind) && !e.exists);
const analysable = [...pages.values()].filter((p) => p.entry.kind !== 'ignore' && hasContent(p.entry));
const ignored = [...pages.values()].filter((p) => p.entry.kind === 'ignore').length;
const noFile = pages.size - analysable.length - ignored;
const deepenState = (e) => (e.kind === 'slot' || e.kind === 'slot-translation' ? (queue.done.has(e.id) ? 'Done' : queue.nextKeys.includes(e.id) ? 'Next' : 'no') : '–');
const slotInfo = (e) => (e.kind === 'slot' || e.kind === 'slot-translation' ? CONTENT.slots.get(e.id) : null);
const langs = (s) => (s ? [s.tr ? 'tr' : null, s.es ? 'es' : null].filter(Boolean).join(' ') || '–' : '–');

// (a) striking distance
out.push(`## (a) Striking distance – position ${OPT.minPos}–${OPT.maxPos}, ≥ ${OPT.minImpr} impressions`, '');
{
  const inRange = analysable.filter((p) => p.position >= OPT.minPos && p.position <= OPT.maxPos);
  const rows = inRange.filter((p) => p.impressions >= OPT.minImpr).sort((a, b) => b.impressions - a.impressions || b.clicks - a.clicks);
  out.push(`${rows.length} pages. Dropped: ${analysable.length - inRange.length} outside the position range, ${inRange.length - rows.length} in range but under ${OPT.minImpr} impressions, ${ignored} noindex/compare URLs ignored, ${noFile} URLs without a content file (see g).`, '');
  out.push(table(['URL', 'Content file', 'Impr.', 'Clicks', 'CTR', 'Pos.', 'Review words', 'Deepen', 'tr/es'],
    rows.slice(0, OPT.limit).map((p) => { const s = slotInfo(p.entry); return [p.key, fileLabel(p.entry), p.impressions, p.clicks, pct(p.ctr), f1(p.position), s ? s.words : '–', deepenState(p.entry), langs(s)]; })));
  out.push(more(rows.length));
}

// (b) page-1 low CTR
out.push(`## (b) Page-1 low CTR – position ≤ ${OPT.page1Max}, CTR under half the median of the same 1-position bucket`, '');
{
  const p1 = analysable.filter((p) => Number.isFinite(p.position) && p.position <= OPT.page1Max);
  const eligible = p1.filter((p) => p.impressions >= OPT.minImpr);
  const buckets = new Map();
  for (const p of eligible) { const b = Math.max(1, Math.floor(p.position)); (buckets.get(b) || buckets.set(b, []).get(b)).push(p); }
  const median = (xs) => { const a = [...xs].sort((x, y) => x - y); return a.length ? (a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2) : NaN; };
  const med = new Map([...buckets].map(([b, ps]) => [b, { n: ps.length, median: median(ps.map((p) => p.ctr)) }]));
  const rows = eligible.filter((p) => { const m = med.get(Math.max(1, Math.floor(p.position))); return m && m.n >= 3 && p.ctr < m.median / 2; }).sort((a, b) => b.impressions - a.impressions);
  const small = [...med].filter(([, m]) => m.n < 3).map(([b]) => b).sort((a, b) => a - b);
  out.push(`${rows.length} pages. Dropped: ${analysable.length - p1.length} not on page 1, ${p1.length - eligible.length} on page 1 but under ${OPT.minImpr} impressions${small.length ? `; buckets ${small.join(', ')} have fewer than 3 pages, so no median was used there` : ''}.`, '');
  out.push('Bucket medians (eligible pages): ' + ([...med].sort((a, b) => a[0] - b[0]).map(([b, m]) => `pos ${b}: ${pct(m.median)} (${m.n})`).join(', ') || 'none'), '');
  out.push('Levers: the title is built from name + RTP + max win (src/lib/seo.ts); the description is the `content/slot-descriptions.json` line.', '');
  out.push(table(['URL', 'Content file', 'Impr.', 'Clicks', 'CTR', 'Bucket median', 'Pos.', 'rtp / maxWin / description'],
    rows.slice(0, OPT.limit).map((p) => { const s = slotInfo(p.entry); const m = med.get(Math.max(1, Math.floor(p.position))); return [p.key, fileLabel(p.entry), p.impressions, p.clicks, pct(p.ctr), pct(m.median), f1(p.position), s ? `${s.rtp != null ? 'rtp ✓' : 'rtp –'} / ${s.maxWin != null ? 'maxWin ✓' : 'maxWin –'} / ${CONTENT.descriptions.has(p.entry.id) ? 'desc ✓' : 'desc MISSING'}` : '–']; })));
  out.push(more(rows.length));
}

// (c) queries we could win
out.push(`## (c) Queries we could win – position ${OPT.minPos}–${OPT.maxQueryPos}, ≥ ${OPT.minQueryImpr} impressions`, '');
if (!byKind('queries').length) out.push('_No Queries table in this export._', '');
else {
  const all = [...queries.values()];
  const inRange = all.filter((q) => q.position >= OPT.minPos && q.position <= OPT.maxQueryPos);
  const rows = inRange.filter((q) => q.impressions >= OPT.minQueryImpr).sort((a, b) => b.impressions - a.impressions || b.clicks - a.clicks);
  const matched = rows.map((q) => ({ q, m: matchQuery(q.key) }));
  const gaps = matched.filter((x) => !x.m);
  out.push(`${rows.length} queries (${gaps.length} with no matching page = **gap**). Dropped: ${all.length - inRange.length} outside the position range, ${inRange.length - rows.length} in range but under ${OPT.minQueryImpr} impressions.`);
  out.push('Matching is heuristic (query minus modifiers like demo/free/oyna/ücretsiz/tragamonedas → slot name, provider name or guide title); "our page pos." is that URL\'s position from Pages.csv when it is in the export.', '');
  out.push(table(['Query', 'Clicks', 'Impr.', 'CTR', 'Pos.', 'Match', 'Our page pos.'],
    matched.slice(0, OPT.limit).map(({ q, m }) => [q.key, q.clicks, q.impressions, pct(q.ctr), f1(q.position), m ? `${m.url} (${m.kind})` : '**gap**', m && pages.get(m.url) ? f1(pages.get(m.url).position) : '–'])));
  out.push(more(matched.length));
  if (gaps.length) {
    out.push('Gap queries (candidate topics for `content/topic-queue.md`, long-tail first):', '');
    for (const { q } of gaps.slice(0, OPT.limit)) out.push(`- ${oneLine(q.key)} – ${q.impressions} impressions, position ${f1(q.position)}`);
    out.push(more(gaps.length));
  }
}

// (d) countries
out.push('## (d) Countries', '');
{
  const t = byKind('countries');
  if (!t.length) out.push('_No Countries table in this export._', '');
  else {
    const rows = t.flatMap((x) => x.body.map((r) => metric(r, x.layout)));
    out.push(table(['Country', 'Clicks', 'Impr.', 'CTR', 'Pos.'], rows.slice(0, OPT.limit).map((r) => [r.key, r.clicks, r.impressions, pct(r.impressions ? r.clicks / r.impressions : r.ctrExport), f1(r.position)])));
    out.push(more(rows.length));
  }
  const d = byKind('devices');
  if (d.length) { out.push('Devices:', '', table(['Device', 'Clicks', 'Impr.', 'CTR', 'Pos.'], d.flatMap((x) => x.body.map((r) => metric(r, x.layout))).map((r) => [r.key, r.clicks, r.impressions, pct(r.impressions ? r.clicks / r.impressions : r.ctrExport), f1(r.position)]))); }
}

// (e) indexing proxy
out.push('## (e) Indexing proxy – slots added in the last 14 days', '');
{
  const since = shiftDays(asOf, -14);
  const recent = [...CONTENT.slots.values()].filter((s) => s.addedAt >= since && s.addedAt <= asOf).sort((a, b) => a.addedAt.localeCompare(b.addedAt) || a.slug.localeCompare(b.slug));
  const seen = recent.filter((s) => (pages.get(`/slots/${s.provider}/${s.slug}`)?.impressions ?? 0) > 0);
  const missing = recent.filter((s) => !seen.includes(s));
  out.push(`${seen.length} of ${recent.length} slots with addedAt ${since}..${asOf} appear in Pages.csv with impressions > 0.`);
  out.push(`This is a lower bound: the export holds at most 1,000 pages${capped.length ? ' (and this one hit the cap)' : ''}, and a page can be indexed without showing yet. The indexed-page count for the fortnightly check comes from the Page indexing export (Table.csv), see docs/GSC.md.`, '');
  if (missing.length) {
    out.push(`Not seen (${missing.length}):`, '');
    for (const s of missing.slice(0, OPT.limit)) out.push(`- /slots/${s.provider}/${s.slug} (added ${s.addedAt}, review ${s.words} words)`);
    out.push(more(missing.length));
  }
  out.push('');
}

// (f) zero-click pages older than 6 months
out.push('## (f) Zero-click slot pages older than 6 months (pruning candidates, docs/CONTENT-PLAN.md)', '');
{
  const cutoff = shiftMonths(asOf, -6);
  const old = [...CONTENT.slots.values()].filter((s) => s.addedAt <= cutoff);
  const zero = old.filter((s) => (pages.get(`/slots/${s.provider}/${s.slug}`)?.clicks ?? 0) === 0).sort((a, b) => a.addedAt.localeCompare(b.addedAt));
  out.push(`${zero.length} of ${old.length} slots with addedAt ≤ ${cutoff} have 0 clicks in this export (absent from Pages.csv counts as 0 – lower bound, see the cap note).`, '');
  if (zero.length) {
    out.push(table(['URL', 'Added', 'Review words', 'Impr.'], zero.slice(0, OPT.limit).map((s) => [`/slots/${s.provider}/${s.slug}`, s.addedAt, s.words, pages.get(`/slots/${s.provider}/${s.slug}`)?.impressions ?? 0])));
    out.push(more(zero.length));
  }
}

// (g) URLs that no longer map to content
out.push('## (g) URLs with no content file – 404 / redirect candidates', '');
{
  const rows = [...pages.values()].filter((p) => p.entry.kind !== 'ignore' && !hasContent(p.entry)).sort((a, b) => b.impressions - a.impressions);
  out.push(`${rows.length} URLs.`, '');
  out.push(table(['URL', 'Expected file', 'Impr.', 'Clicks', 'Pos.'], rows.slice(0, OPT.limit).map((p) => [p.key, fileLabel(p.entry), p.impressions, p.clicks, f1(p.position)])));
  out.push(more(rows.length));
}

const report = out.join('\n').replace(/\n{3,}/g, '\n\n');
process.stdout.write(report);
const reportPath = OPT.report || path.join(ROOT, '.gsc', `report-${asOf}.md`);
fs.mkdirSync(path.dirname(reportPath), { recursive: true });
fs.writeFileSync(reportPath, report);
console.error(`\nSaved report to ${rel(reportPath)}`);
