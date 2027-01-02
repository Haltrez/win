import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { marked } from 'marked';
import type { Author, Casino, Guide, Provider, Slot } from './types';
import { releaseKey } from './format';
import { hasDemo } from './seo';

/**
 * File-based content layer. All reads happen at build time (pages are statically generated),
 * so the public site has no database dependency. To move to a headless CMS (Sanity, Payload,
 * Strapi, Contentful) replace the bodies of these functions – every page consumes only this API.
 */
const ROOT = path.join(process.cwd(), 'content');
const cache = new Map<string, unknown>();
function memo<T>(key: string, fn: () => T): T {
  if (!cache.has(key)) cache.set(key, fn());
  return cache.get(key) as T;
}
const readJson = <T,>(p: string): T => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8')) as T;

export const getProviders = () =>
  memo('providers', () => readJson<Provider[]>('providers.json').sort((a, b) => a.tier - b.tier || a.name.localeCompare(b.name)));
export const getProvider = (slug: string) => getProviders().find((p) => p.slug === slug);

export const getSlots = () =>
  memo('slots', () => {
    const dir = path.join(ROOT, 'slots');
    const out: Slot[] = [];
    for (const prov of fs.readdirSync(dir)) {
      const pdir = path.join(dir, prov);
      if (!fs.statSync(pdir).isDirectory()) continue;
      for (const f of fs.readdirSync(pdir)) if (f.endsWith('.json')) out.push(JSON.parse(fs.readFileSync(path.join(pdir, f), 'utf8')));
    }
    return out.sort((a, b) => releaseKey(b).localeCompare(releaseKey(a)) || a.name.localeCompare(b.name));
  });
export const getSlot = (provider: string, slug: string) => getSlots().find((s) => s.provider === provider && s.slug === slug);
export const getSlotBySlug = (slug: string) => getSlots().find((s) => s.slug === slug);
export const getSlotsByProvider = (provider: string) => getSlots().filter((s) => s.provider === provider);

/** Popular slots a casino carries, for its review page: round-robin across the casino's studios so one studio doesn't
 *  fill the rail, rated games first, then the longest (deepened) reviews; demo-only so every card plays here first. */
export function getSlotsForCasino(providers: string[], limit = 8): Slot[] {
  const score = (s: Slot) => (s.rating ?? 0) * 10_000 + (s.review?.length ?? 0);
  const pools = providers.map((prov) => getSlotsByProvider(prov).filter((s) => s.demoUrl || s.demoLink).sort((a, b) => score(b) - score(a)));
  const out: Slot[] = [];
  for (let i = 0; out.length < limit && pools.some((pool) => pool.length > i); i++) {
    for (const pool of pools) if (pool[i] && out.length < limit) out.push(pool[i]);
  }
  return out;
}

export const getCasinos = () => memo('casinos', () => readJson<Casino[]>('casinos.json').sort((a, b) => b.rating - a.rating));
export const getCasino = (slug: string) => getCasinos().find((c) => c.slug === slug);
/** Casinos that carry the given provider – used by "best casinos for this slot" modules. */
/** Sweepstakes brands (US-only) are listed on every slot page as the first US choice; their pop-up copy doesn't claim the exact game. */
export const getCasinosForProvider = (provider: string) => getCasinos().filter((c) => c.sweeps || c.providers.includes(provider));

export const getAuthors = () => memo('authors', () => readJson<Author[]>('authors.json'));
export const getAuthor = (slug: string) => getAuthors().find((a) => a.slug === slug) ?? getAuthors()[0];

/** Family rules for series that share a brand rather than a name stem. */
const FAMILY: [RegExp, string, string?][] = [
  [/^le /i, 'le-smokey', 'hacksaw-gaming'],
  [/^big bass/i, 'big-bass', 'pragmatic-play'],
  [/^tombstone/i, 'tombstone', 'nolimit-city'],
  [/^(donny|danny dollar)/i, 'cash-kings', 'hacksaw-gaming'],
  [/^(the )?wildos/i, 'wildos', 'thunderkick'],
];

/** Normalised series key: strips sequel numbers, editions and subtitles ("Mental II" → "mental"). */
export function seriesKey(s: Pick<Slot, 'name' | 'provider'>): string | null {
  for (const [re, key, prov] of FAMILY) if (re.test(s.name) && (!prov || prov === s.provider)) return key;
  let b = s.name.toLowerCase().replace(/[®™]/g, '').replace(/^epic\s+/, '').replace(/\s*[:\-–]\s.*$/, '');
  b = b.replace(/\b(ii|iii|iv|\d{1,4}|reborn|deluxe|megaways|super|dice|xmas|christmas edition|hold\s*&\s*win|hold and win|xnudge|xways|xbomb|xsplit|xpays|scratch|ultra|extreme|returns|rising|unleashed|power nudge)\b.*$/, '').trim();
  return b.length >= 4 ? `${s.provider}:${b}` : null;
}

const FAMILY_LABEL: Record<string, string> = { 'le-smokey': "Hacksaw's \"Le\" (Smokey)", 'big-bass': 'Big Bass', tombstone: 'Tombstone', 'cash-kings': 'Cash Kings', wildos: 'Wildos' };
/** Human-readable series name: the family label, or the shortest member name without sequel suffixes. */
export function seriesLabel(slot: Slot): string {
  const k = seriesKey(slot);
  if (k && FAMILY_LABEL[k]) return FAMILY_LABEL[k];
  const all = [slot, ...getSeries(slot)].sort((a, b) => a.name.length - b.name.length);
  return all[0].name.replace(/[®™]/g, '').replace(/\s*[:\-–]\s.*$/, '').replace(/\s+(II|III|\d+)$/, '').trim();
}

/** Other slots in the same series, oldest first. */
export function getSeries(slot: Slot): Slot[] {
  const k = seriesKey(slot);
  if (!k) return [];
  const groups = memo('series', () => {
    const m = new Map<string, Slot[]>();
    for (const s of getSlots()) { const key = seriesKey(s); if (key) m.set(key, [...(m.get(key) ?? []), s]); }
    return m;
  });
  return (groups.get(k) ?? []).filter((s) => s.slug !== slot.slug).sort((a, b) => releaseKey(a).localeCompare(releaseKey(b)) || a.name.length - b.name.length);
}

/** Curated pairs from comparisons.json plus automatic "original vs sequel" pairs for every series. */
export const getComparisons = () =>
  memo('comparisons', () => {
    const manual = readJson<[string, string][]>('comparisons.json');
    const seen = new Set(manual.map(([a, b]) => [a, b].sort().join('|')));
    const auto: [string, string][] = [];
    const done = new Set<string>();
    for (const s of getSlots()) {
      const k = seriesKey(s);
      if (!k || done.has(k)) continue;
      done.add(k);
      const fam = [s, ...getSeries(s)].sort((a, b) => releaseKey(a).localeCompare(releaseKey(b)) || a.name.length - b.name.length);
      if (fam.length < 2) continue;
      const [orig, ...rest] = fam;
      for (const o of rest.slice(0, 6)) {
        const key = [orig.slug, o.slug].sort().join('|');
        if (!seen.has(key)) { seen.add(key); auto.push([orig.slug, o.slug]); }
      }
    }
    return [...manual, ...auto]
      .map(([a, b]) => ({ slug: `${a}-vs-${b}`, a: getSlotBySlug(a)!, b: getSlotBySlug(b)! }))
      .filter((c) => c.a && c.b);
  });

const isoDate = (d: unknown) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d));

export const getGuides = () =>
  memo('guides', () => {
    const dir = path.join(ROOT, 'guides');
    return fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.md'))
      .map((f) => {
        const { data, content } = matter(fs.readFileSync(path.join(dir, f), 'utf8'));
        const words = content.split(/\s+/).length;
        return {
          ...(data as Omit<Guide, 'html' | 'readingMinutes' | 'slug'>),
          slug: f.replace(/\.md$/, ''),
          html: marked.parse(content, { async: false }) as string,
          readingMinutes: Math.max(1, Math.round(words / 230)),
          publishedAt: isoDate(data.publishedAt),
          updatedAt: isoDate(data.updatedAt),
        } as Guide;
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  });
export const getGuide = (slug: string) => getGuides().find((g) => g.slug === slug);

/** FNV-1a 32-bit hash: dependency-free and stable across builds, used only as a deterministic tie-break. */
function fnv1a(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}

/** Shared mechanics ×1 + shared themes ×2 + same provider +2 + same published volatility +1. */
function similarity(a: Slot, b: Slot): number {
  let score = 0;
  for (const m of b.mechanics) if (a.mechanics.includes(m)) score += 1;
  for (const t of b.themes) if (a.themes.includes(t)) score += 2;
  if (b.provider === a.provider) score += 2;
  if (b.volatility && b.volatility === a.volatility) score += 1;
  return score;
}

/**
 * Related slots: explicit editorial picks (`related`) first, then a similarity score on mechanics/themes/provider/volatility.
 *
 * How the scored part is chosen (picks are never filtered or reordered):
 *  - Score = shared mechanics ×1 + shared themes ×2 + same provider +2 + same published volatility +1 (unchanged).
 *  - Tie-break: equal scores are ordered by a stable hash of the (page slug, candidate slug) pair, not by release date.
 *    The old tie-break was getSlots() order (newest release first), so the newest games won every tie on every page: inbound
 *    rail links piled up on a few recent releases while ~130 slots received none. Hashing the pair spreads tie wins across
 *    the catalogue, differs from page to page, and is still deterministic (same content → same HTML on every build).
 *  - Playability: when enough candidates with a positive score have a demo (hasDemo), slots without one are left out –
 *    the rail's call to action is "play next". Otherwise every slot stays eligible.
 *  - Provider diversity: at most ⌈2/3⌉ of the scored slots (4 of 6) share the page's provider, provided enough other-provider
 *    slots with a positive score exist. The ratio holds for every prefix of the returned list (same, same, other, ...) and
 *    does not depend on `limit`, so a caller may over-fetch (12 + series length), drop entries such as series members and
 *    slice to 6 without losing the mix.
 * Cost per page: one pass over the catalogue to score, one sort of the candidates, then linear merges.
 */
export function getRelatedSlots(slot: Slot, limit = 6): Slot[] {
  const picked = (slot.related ?? []).map(getSlotBySlug).filter((x): x is Slot => Boolean(x));
  const want = Math.max(0, limit - picked.length);
  if (!want) return picked.slice(0, limit);
  type Cand = { s: Slot; score: number; same: boolean; tie: number };
  const scored: Cand[] = [];
  for (const s of getSlots()) {
    // Identity check on purpose: getSlotBySlug returns the same memoised instances as getSlots().
    if (s.slug === slot.slug || picked.includes(s)) continue;
    scored.push({ s, score: similarity(slot, s), same: s.provider === slot.provider, tie: fnv1a(`${slot.slug}|${s.slug}`) });
  }
  scored.sort((a, b) => b.score - a.score || a.tie - b.tie || a.s.slug.localeCompare(b.s.slug));

  const playable = scored.filter((c) => hasDemo(c.s));
  const pool = playable.filter((c) => c.score > 0).length >= want ? playable : scored;

  const cap = Math.ceil((want * 2) / 3);
  const same = pool.filter((c) => c.same);
  const other = pool.filter((c) => !c.same);
  const out: Slot[] = [];
  if (other.filter((c) => c.score > 0).length < want - cap) {
    for (const c of pool.slice(0, want)) out.push(c.s);
  } else {
    let si = 0, oi = 0;
    while (out.length < want && (si < same.length || oi < other.length)) {
      // ⌈2/3⌉ of every prefix, independent of `want`: scaling `cap` by `want` rounded up to S S S O for limits that are not
      // multiples of 3 (e.g. 13 = 12 + one series member), so 5 of the first 6 could share the provider.
      const allowedSame = Math.ceil(((out.length + 1) * 2) / 3);
      const otherOk = oi < other.length && (other[oi].score > 0 || si >= same.length);
      if (si < same.length && (si < allowedSame || !otherOk)) out.push(same[si++].s);
      else if (oi < other.length) out.push(other[oi++].s);
      else out.push(same[si++].s);
    }
  }
  return [...picked, ...out].slice(0, limit);
}

/** Every slot page should be linked from the "Play next" rail (or "Try next") of at least this many other slot pages. */
const MIN_INBOUND = 3;
/** At most this many games are added to one page's rail to reach MIN_INBOUND. */
const MAX_EXTRA = 3;

/**
 * "Play next" rails for the whole catalogue: the 6 related slots of each page, plus up to MAX_EXTRA more so that slots
 * few pages link to get at least MIN_INBOUND links. An added game goes to the most similar pages that have room, so the
 * original six never change. Series members (linked from "Also see") and "Try next" picks are left out of the rail.
 */
const getRails = () =>
  memo('rails', () => {
    const slots = getSlots();
    const rails = new Map<Slot, Slot[]>();
    const skip = new Map<Slot, Set<Slot>>();
    const inbound = new Map<Slot, number>(slots.map((s) => [s, 0]));
    const extra = new Map<Slot, number>();
    const add = (s: Slot) => inbound.set(s, (inbound.get(s) ?? 0) + 1);
    for (const s of slots) {
      const series = getSeries(s);
      const tryNext = (s.tryNext ?? []).map(getSlotBySlug).filter((x): x is Slot => Boolean(x));
      const out = new Set<Slot>([s, ...series, ...tryNext]);
      // Over-fetch (12 plus one per series member), so big series such as Big Bass cannot empty the rail.
      const rail = getRelatedSlots(s, 12 + series.length).filter((r) => !out.has(r)).slice(0, 6);
      rails.set(s, rail);
      skip.set(s, out);
      rail.forEach(add);
      tryNext.forEach(add);
    }
    const needy = slots.filter((s) => inbound.get(s)! < MIN_INBOUND).sort((a, b) => inbound.get(a)! - inbound.get(b)! || a.slug.localeCompare(b.slug));
    for (const s of needy) {
      const hosts = slots
        .filter((h) => (extra.get(h) ?? 0) < MAX_EXTRA && !skip.get(h)!.has(s) && !rails.get(h)!.includes(s))
        .map((h) => ({ h, score: similarity(h, s), tie: fnv1a(`${h.slug}|${s.slug}`) }))
        .sort((a, b) => b.score - a.score || a.tie - b.tie);
      for (const { h } of hosts.slice(0, MIN_INBOUND - inbound.get(s)!)) {
        rails.get(h)!.push(s);
        extra.set(h, (extra.get(h) ?? 0) + 1);
        add(s);
      }
    }
    return rails;
  });
export const getSlotRail = (slot: Slot): Slot[] => getRails().get(slot) ?? [];

export function slotUrl(s: Pick<Slot, 'provider' | 'slug'>) {
  return `/slots/${s.provider}/${s.slug}`;
}

export const slotLetter = (name: string) => (/^[a-z]/i.test(name) ? name[0].toLowerCase() : '0-9');
export const getLetters = () => [...new Set(getSlots().map((s) => slotLetter(s.name)))].sort();

/** Announced slots not yet released (content/upcoming.json, filled by the weekly run from official provider announcements). */
export type UpcomingSlot = { name: string; provider: string; releaseDate: string; source: string; note?: string };
export const getUpcoming = (today = new Date().toISOString().slice(0, 10)) =>
  (fs.existsSync(path.join(ROOT, 'upcoming.json')) ? readJson<UpcomingSlot[]>('upcoming.json') : [])
    .filter((u) => u.releaseDate >= today)
    .sort((a, b) => a.releaseDate.localeCompare(b.releaseDate));
