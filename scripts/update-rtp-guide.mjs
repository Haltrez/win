#!/usr/bin/env node
/**
 * Keep the "Average slot RTP by provider" guide in step with the slot database.
 *
 * Rebuilds, from content/slots, the data-driven parts of content/guides/average-slot-rtp-by-provider.md:
 *  - between <!-- rtp-table:start --> and <!-- rtp-table:end -->: the provider table (slots with a provider-published
 *    RTP, average, median, highest, lowest), the totals row and sentence, the small-provider sentence and the
 *    "Data as of <date>" line;
 *  - the game count (and year) in the frontmatter title and description;
 *  - the two statistics FAQ answers in the frontmatter (highest-average provider, typical RTP);
 *  - frontmatter updatedAt → today, but only when a figure, count or name above actually changed. The two
 *    "data as of" dates are not compared, so a run on a later day with identical slot data writes nothing and
 *    --check stays green; the dates move only together with a real change.
 * Everything else (the per-provider commentary) is left exactly as written.
 *
 * Only provider-published figures count: slots with rtpSource "third-party" or rtp null are excluded, as on the cost
 * calculator and the RTP comparison tool.
 *
 *   node scripts/update-rtp-guide.mjs            # rewrite the guide (npm run rtp-guide)
 *   node scripts/update-rtp-guide.mjs --check    # exit 1 when the guide is stale; writes nothing
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve('content');
const GUIDE = path.join(ROOT, 'guides', 'average-slot-rtp-by-provider.md');
const START = '<!-- rtp-table:start -->';
const END = '<!-- rtp-table:end -->';
/** Providers with fewer RTP figures than this are summarised in a sentence instead of a table row. */
const MIN_TABLE_ROW = 10;
const check = process.argv.includes('--check');

// ---- data -----------------------------------------------------------------------------------------------------------
const providers = JSON.parse(fs.readFileSync(path.join(ROOT, 'providers.json'), 'utf8'));
const providerName = new Map(providers.map((p) => [p.slug, p.name]));

/** @type {Map<string, { total: number; rtps: number[] }>} */
const byProvider = new Map();
let totalSlots = 0;
for (const prov of fs.readdirSync(path.join(ROOT, 'slots'))) {
  const dir = path.join(ROOT, 'slots', prov);
  if (!fs.statSync(dir).isDirectory()) continue;
  const e = { total: 0, rtps: [] };
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    const s = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    e.total++;
    totalSlots++;
    if (s.rtp != null && s.rtpSource !== 'third-party') e.rtps.push(s.rtp);
  }
  if (e.total) byProvider.set(prov, e);
}

const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const median = (a) => { const b = [...a].sort((x, y) => x - y); const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const pct = (v) => `${v.toFixed(2)}%`;
const num = (n) => n.toLocaleString('en-US');
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const word = (n) => WORDS[n] ?? String(n);
const list = (xs) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const today = new Date().toISOString().slice(0, 10);
const longDate = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

const stats = [...byProvider]
  .filter(([, e]) => e.rtps.length)
  .map(([slug, e]) => ({ slug, name: providerName.get(slug) ?? slug, total: e.total, n: e.rtps.length, mean: mean(e.rtps), median: median(e.rtps), max: Math.max(...e.rtps), min: Math.min(...e.rtps) }))
  .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
const tableRows = stats.filter((s) => s.n >= MIN_TABLE_ROW);
const smallRows = stats.filter((s) => s.n < MIN_TABLE_ROW);
const all = [...byProvider.values()].flatMap((e) => e.rtps);
if (!all.length) throw new Error('No provider-published RTP found under content/slots');
const allMean = mean(all);
const allMedian = median(all);

// ---- generated text -------------------------------------------------------------------------------------------------
const table = [
  '| Provider | Slots with official RTP | Average RTP | Median RTP | Highest | Lowest |',
  '|---|---|---|---|---|---|',
  ...tableRows.map((s) => `| [${s.name}](/providers/${s.slug}) | ${s.n < s.total ? `${num(s.n)} of ${num(s.total)}` : num(s.n)} | ${pct(s.mean)} | ${pct(s.median)} | ${pct(s.max)} | ${pct(s.min)} |`),
  `| **All ${num(all.length)} slots** | ${num(all.length)} | **${pct(allMean)}** | **${pct(allMedian)}** | | |`,
].join('\n');

const totals = `Across all **${num(all.length)} slots with a provider-published RTP** (${num(totalSlots)} slots are listed on Scatter Drop; the rest have no official figure), the average is **${pct(allMean)}** and the median **${pct(allMedian)}**.`;

const small = smallRows.length
  ? `We also cover a few famous games from ${list(smallRows.map((s) => s.name))}. With only ${smallRows.length > 1 && Math.min(...smallRows.map((s) => s.n)) !== Math.max(...smallRows.map((s) => s.n)) ? `${word(Math.min(...smallRows.map((s) => s.n)))} to ${word(Math.max(...smallRows.map((s) => s.n)))}` : word(smallRows[0].n)} game${Math.max(...smallRows.map((s) => s.n)) === 1 ? '' : 's'} each, their averages (all between ${pct(Math.min(...smallRows.map((s) => s.mean)))} and ${pct(Math.max(...smallRows.map((s) => s.mean)))}) say more about those particular hits than about the studios.`
  : '';

const asOf = `*Data as of ${longDate(today)}, regenerated from the Scatter Drop slot database (provider-published RTPs only; third-party figures are not counted).*`;

const region = [START, table, '', totals, ...(small ? ['', small] : []), '', asOf, END].join('\n');

const byMean = [...tableRows].sort((a, b) => b.mean - a.mean);
const faqHighest = byMean.length >= 2
  ? `Among providers with at least ${MIN_TABLE_ROW} slots on our site, ${byMean[0].name} has the highest average published RTP at ${pct(byMean[0].mean)} across ${num(byMean[0].n)} slots, followed by ${byMean[1].name} at ${pct(byMean[1].mean)} across ${num(byMean[1].n)} slots. Providers with fewer games on the site are left out of this ranking because a handful of titles says little about a studio.`
  : null;
const faqTypical = `Across the ${num(all.length)} slots with an official RTP on Scatter Drop (data as of ${longDate(today)}), the average is ${pct(allMean)} and the median is ${pct(allMedian)}. Anything above about 96.5% is above average; below 95% is on the low side.`;

// ---- apply ----------------------------------------------------------------------------------------------------------
const before = fs.readFileSync(GUIDE, 'utf8');
const a = before.indexOf(START);
const b = before.indexOf(END);
if (a < 0 || b < 0 || b < a) throw new Error(`${path.relative(process.cwd(), GUIDE)}: markers ${START} / ${END} not found`);
let after = before.slice(0, a) + region + before.slice(b + END.length);

// Frontmatter: game count and year in the title, count in the description, the two statistics FAQ answers.
after = after.replace(/^(title: ".*?)\d[\d,]* Games Compared \(\d{4}(?: Data)?\)/m, `$1${num(all.length)} Games Compared (${today.slice(0, 4)})`);
after = after.replace(/^(description: ".*?official RTP of )\d[\d,]*( slots)/m, `$1${num(all.length)}$2`);
const setFaq = (md, q, answer) => {
  if (!answer) return md;
  const re = new RegExp(`(- q: "${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"\\n\\s+a: )"[^"\\n]*"`);
  if (!re.test(md)) { console.warn(`warning: FAQ question not found, answer left as is: ${q}`); return md; }
  return md.replace(re, `$1"${answer.replace(/"/g, '')}"`);
};
after = setFaq(after, 'Which slot provider has the highest average RTP?', faqHighest);
after = setFaq(after, 'What is a normal RTP for an online slot?', faqTypical);

// Compare figure-bearing text only: the "Data as of <date>" / "data as of <date>" dates are masked on both sides, so a
// run on another day with unchanged slot data is not a change (no rewrite, no updatedAt / dateModified / lastmod bump).
const maskDates = (md) => md.replace(/([Dd]ata as of )\d{1,2} [A-Z][a-z]+ \d{4}/g, '$1<date>');
const changed = maskDates(after) !== maskDates(before);
if (changed && /^updatedAt: .*$/m.test(after)) after = after.replace(/^updatedAt: .*$/m, `updatedAt: ${today}`);

console.log(`${num(all.length)} of ${num(totalSlots)} slots have a provider-published RTP · average ${pct(allMean)} · median ${pct(allMedian)} · ${tableRows.length} providers in the table, ${smallRows.length} summarised`);
if (!changed) { console.log('Guide already up to date – nothing written.'); process.exit(0); }
if (check) { console.log('Guide is stale (run without --check to rewrite it).'); process.exit(1); }

// Atomic write: another process may read the guide while we write.
const tmp = `${GUIDE}.${process.pid}.tmp`;
fs.writeFileSync(tmp, after.endsWith('\n') ? after : `${after}\n`);
fs.renameSync(tmp, GUIDE);
console.log(`Rewrote ${path.relative(process.cwd(), GUIDE)} (updatedAt ${today}).`);
