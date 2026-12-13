import Link from 'next/link';
import { notFound } from 'next/navigation';
import { marked } from 'marked';
import { FEATURES, SITE } from '@/lib/config';
import { getAuthor, getCasinosForProvider, getComparisons, getGuides, getProvider, getRelatedSlots, getSeries, seriesLabel, getSlot, getSlotBySlug, getSlots, getSlotsByProvider, slotUrl } from '@/lib/data';
import { getCategoriesForSlot } from '@/lib/categories';
import { abs, buildMetadata, hasDemo, slotDescription, slotTitle } from '@/lib/seo';
import { slotGame, webPage } from '@/lib/schema';
import { HREFLANG, localeSlotUrl, slotLanguages } from '@/lib/i18n';
import { fmtDate, fmtRelease, fmtRtp, fmtX, VOLATILITY_LABEL, volScore } from '@/lib/format';
import type { Slot } from '@/lib/types';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { JsonLd } from '@/components/JsonLd';
import { VoteButtons } from '@/components/VoteButtons';
import { DemoEmbed } from '@/components/DemoEmbed';
import { StatsTable } from '@/components/StatsTable';
import { CasinoModule } from '@/components/CasinoModule';
import { SlotRail } from '@/components/SlotCard';
import { ClipCard } from '@/components/ClipCard';
import { BestCasinoButton } from '@/components/BestCasinoButton';
import { PlayForRealLogos } from '@/components/PlayForRealLogos';
import { getClipsForSlot } from '@/lib/wins';
import { FAQ, type FaqItem } from '@/components/FAQ';
import { Subscribe } from '@/components/Subscribe';
import { FavoriteButton } from '@/components/Favorites';

type Params = { provider: string; slot: string };
export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  return getSlots().map((s) => ({ provider: s.provider, slot: s.slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }) {
  const { provider, slot } = await params;
  const s = getSlot(provider, slot);
  const p = getProvider(provider);
  if (!s || !p) return {};
  const langs = slotLanguages(s);
  return buildMetadata({ title: slotTitle(s, p), absoluteTitle: true, description: slotDescription(s, p), path: slotUrl(s), type: 'article', modifiedTime: s.updatedAt, publishedTime: s.releaseDate ?? undefined, image: abs(`/og/${s.provider}/${s.slug}`), imageAlt: `${s.name} by ${p.name}: RTP, volatility and max win`, ...(langs.length ? { languages: { en: slotUrl(s), 'x-default': slotUrl(s), ...Object.fromEntries(langs.map((l) => [HREFLANG[l], localeSlotUrl(l, s)])) } } : {}) });
}

function volatilityNote(s: Slot) {
  if (!s.volatility) return `The provider hasn't published an official volatility rating for ${s.name}, so we don't label it. Judge it from the demo: if wins are rare but bonus rounds carry most of the value, treat it as a higher-variance game and size your stake accordingly.`;
  const v = volScore(s.volatility);
  if (v >= 6) return `${s.name} is a very high volatility slot. Most sessions will be dominated by small wins and dead spins, with the bulk of its return concentrated in rare bonus rounds. A short session can easily lose its whole budget without a meaningful hit – the demo is the safest way to see how swingy it really is.`;
  if (v >= 5) return `${s.name} is a high volatility slot: expect longer stretches between meaningful wins and larger swings in your balance than on a medium-volatility game. The bonus round carries much of the game's value.`;
  if (v >= 3) return `${s.name} sits in the medium volatility range, so wins arrive more regularly than on high-variance games but are usually smaller. It suits longer sessions at a steady stake.`;
  return `${s.name} is a low volatility slot with frequent small wins${s.maxWin ? ` and a modest ${fmtX(s.maxWin)} cap` : ''}. It won't produce huge hits, but your balance usually moves more slowly.`;
}

/** Guides matched to this slot's mechanics first, then the core RTP / volatility / max-win guides. */
const MECH_GUIDE: [(s: Slot) => boolean, string][] = [
  [(s) => /super scatter/i.test(s.name), 'super-scatter-slots-explained'],
  [(s) => s.provider === 'hacksaw-gaming' && /^le /i.test(s.name), 'hacksaw-le-series-explained'],
  [(s) => s.provider === 'wazdan', 'wazdan-slots-explained'],
  [(s) => s.mechanics.some((m) => ['xnudge', 'xways', 'xbomb'].includes(m)), 'nolimit-city-x-mechanics-explained'],
  [(s) => s.provider === 'hacksaw-gaming' && /duel/i.test(s.review + s.features.map((f) => f.name).join(' ')), 'duelreels-explained'],
  [(s) => s.mechanics.includes('hold-and-win'), 'hold-and-win-explained'],
  [(s) => s.mechanics.includes('megaways'), 'what-is-megaways'],
  [(s) => s.mechanics.includes('cluster-pays'), 'cluster-pays-explained'],
  [(s) => s.mechanics.some((m) => ['tumble', 'cascades'].includes(m)), 'tumbling-reels-explained'],
  [(s) => s.mechanics.some((m) => ['sticky-wilds', 'respins', 'walking-wilds'].includes(m)), 'sticky-wilds-and-respins-explained'],
  [(s) => s.mechanics.includes('bonus-buy'), 'bonus-buy-explained'],
  [(s) => !!s.hitRate, 'hit-frequency-explained'],
  [(s) => s.mechanics.includes('free-spins'), 'free-spins-explained'],
  [(s) => (s.maxWin ?? 0) >= 20000, 'slot-max-win-inflation'],
];
/** Features heading in the words players search for ("X free spins and bonus buy"). */
function featureHeading(s: Slot): string {
  const parts: string[] = [];
  if (s.mechanics.includes('free-spins')) parts.push('free spins');
  if (s.mechanics.includes('hold-and-win')) parts.push('hold and win');
  if (s.mechanics.includes('bonus-buy')) parts.push('bonus buy');
  if (!parts.length) return `${s.name} features and bonus rounds`;
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
  return `${s.name} features: ${list}`;
}

/** True when `src` is an http(s) URL on the provider's own website (same registrable host, `www.` ignored, subdomains allowed). */
function isProviderUrl(src: string, website: string): boolean {
  if (!/^https?:\/\//.test(src)) return false;
  try {
    const host = new URL(src).hostname.replace(/^www\./, '').toLowerCase();
    const own = new URL(website).hostname.replace(/^www\./, '').toLowerCase();
    return host === own || host.endsWith(`.${own}`);
  } catch {
    return false;
  }
}

function pickGuides(s: Slot) {
  const all = getGuides();
  const want = [
    ...all.filter((g) => g.relatedSlots?.includes(s.slug)).map((g) => g.slug),
    ...MECH_GUIDE.filter(([f]) => f(s)).map(([, g]) => g),
    'rtp-explained', 'slot-volatility-explained', 'how-max-win-works',
  ];
  return [...new Set(want)].map((slug) => all.find((g) => g.slug === slug)).filter(Boolean).slice(0, 5) as ReturnType<typeof getGuides>;
}

/**
 * One sibling comparison ("Is <sibling> higher RTP than <slot>?") when the series has another member on the site and both
 * carry a provider-published RTP. States both figures and links the sibling; the FAQPage JSON-LD gets the same text.
 */
function siblingFaq(s: Slot, series: Slot[], providerName: string): FaqItem | null {
  if (s.rtp == null || s.rtpSource === 'third-party') return null;
  const sib = series.find((x) => x.rtp != null && x.rtpSource !== 'third-party');
  if (!sib || sib.rtp == null) return null;
  const diff = Math.round((sib.rtp - s.rtp) * 100) / 100;
  const pts = `${Math.abs(diff).toFixed(2)} percentage points`;
  const verdict = diff > 0
    ? `Yes. ${sib.name} has a published default RTP of ${fmtRtp(sib.rtp)}, ${pts} above ${s.name} at ${fmtRtp(s.rtp)}.`
    : diff < 0
      ? `No. ${sib.name} has a published default RTP of ${fmtRtp(sib.rtp)}, ${pts} below ${s.name} at ${fmtRtp(s.rtp)}.`
      : `No. ${sib.name} and ${s.name} share the same published default RTP of ${fmtRtp(s.rtp)}.`;
  const body = `${verdict} Both figures are ${providerName}'s default versions; casinos may run a lower RTP setting of either game, so check the in-game info screen.`;
  const linkText = `See the ${sib.name} review`;
  return { q: `Is ${sib.name} higher RTP than ${s.name}?`, a: `${body} ${linkText}.`, node: <>{body} <Link href={slotUrl(sib)}>{linkText}</Link>.</> };
}

function autoFaq(s: Slot, providerName: string, series: Slot[] = []): FaqItem[] {
  const sibling = siblingFaq(s, series, providerName);
  const f: FaqItem[] = [
    { q: `What is the RTP of ${s.name}?`, a: s.rtp == null ? `${providerName} has not published an RTP for ${s.name}, and we don't guess. The in-game info screen shows the exact RTP of the version a casino is running.` : `The ${s.rtpSource === 'third-party' ? 'RTP reported by independent slot databases' : 'highest published RTP'} of ${s.name} is ${fmtRtp(s.rtp)}.${s.rtpSource === 'third-party' ? ` ${providerName} has not confirmed this figure, so check the in-game info screen.` : ''}${s.rtpVariants?.length ? ` ${providerName} also offers casinos versions at ${s.rtpVariants.map(fmtRtp).join(', ')}, so check the game's info screen to see which one you are playing.` : ' Casinos may be able to configure a lower RTP – always check the in-game info screen.'}` },
    ...(sibling ? [sibling] : []),
    ...(s.maxWin ? [{ q: `What is the max win on ${s.name}?`, a: `${s.name} has a maximum win of ${fmtX(s.maxWin)} your stake. Max wins are extremely rare and should not be expected in normal play.` }] : []),
    ...(s.volatility ? [{ q: `Is ${s.name} high volatility?`, a: `${s.name} is rated ${VOLATILITY_LABEL[s.volatility].toLowerCase()} volatility ${s.volatilitySource === 'third-party' ? 'by independent slot databases' : `by ${providerName}`}. ${volScore(s.volatility) >= 5 ? 'Wins are less frequent but can be larger.' : 'Wins tend to be more frequent but smaller.'}` }] : []),
    { q: `Can I play the ${s.name} demo for free?`, a: s.demoLink ? `Yes. ${providerName} offers a free ${s.name} demo on its official website; the Play button on this page opens it. No sign-up or deposit is needed.` : s.demoUrl ? `Yes. You can play the official ${s.name} demo on this page with play money – no sign-up, download or deposit required.` : `Not yet. We only offer official demos, and ${providerName} doesn't currently provide one we can show for ${s.name}. The review and data on this page are still based on ${providerName}'s official information.` },
    ...(s.demoUrl || s.demoLink ? [
      { q: `Is the ${s.name} demo the same as the real game?`, a: `Yes. The demo is ${providerName}'s own game with the same reels, features and paytable; only the balance is play money. One difference to know: casinos can sometimes run a different RTP version than the demo, so check the info screen when playing for real.` },
      { q: `Can I play the ${s.name} demo on mobile?`, a: `Yes. The ${s.name} demo runs in your phone's browser on iPhone and Android with nothing to install.${s.demoUrl && !s.demoLink ? ' Tap Full screen for the best view.' : ''}` },
    ] : []),
    { q: `Does ${s.name} have a bonus buy?`, a: s.mechanics.includes('bonus-buy') ? `Yes, ${s.name} includes a bonus buy option in markets where it is permitted. It is not available in Great Britain and some other regulated markets. Buying the bonus does not improve your odds.` : `No, ${s.name} does not offer a bonus buy. The bonus has to be triggered naturally.` },
  ];
  return [...f, ...(s.faq ?? [])];
}

export default async function SlotPage({ params }: { params: Promise<Params> }) {
  const { provider, slot } = await params;
  const s = getSlot(provider, slot);
  const p = getProvider(provider);
  if (!s || !p) notFound();
  const url = slotUrl(s);
  const author = getAuthor(s.author);
  const casinos = getCasinosForProvider(p.slug);
  const series = getSeries(s);
  const tryNext = (s.tryNext ?? []).map(getSlotBySlug).filter((x): x is Slot => Boolean(x));
  // Over-fetch (12 plus one per series member, so big series such as Big Bass cannot empty the rail), then drop series members
  // (already linked from "Also see") and the curated "Try next" picks, then slice to 6.
  const related = getRelatedSlots(s, 12 + series.length).filter((r) => !series.some((x) => x.slug === r.slug) && !tryNext.includes(r)).slice(0, 6);
  const cats = getCategoriesForSlot(s);
  const comparisons = getComparisons().filter((c) => c.a.slug === s.slug || c.b.slug === s.slug);
  const guides = pickGuides(s);
  const reviewHtmlFull = marked.parse(s.review, { async: false }) as string;
  // The review's opening paragraph is rendered right under the demo, ahead of the casino block and the related rail,
  // so readers and AI search engines meet the citable "<name> is a <provider> slot…" sentence before ~25 KB of card markup.
  // The casino cards keep their position (owner decision, 13 Dec). Single-paragraph reviews are not split.
  const leadMatch = /^\s*<p>([\s\S]*?)<\/p>\s*([\s\S]*<p>[\s\S]*)$/.exec(reviewHtmlFull);
  const reviewLead = leadMatch ? leadMatch[1] : null;
  const reviewHtml = leadMatch ? leadMatch[2] : reviewHtmlFull;
  const demo = hasDemo(s);
  const clips = getClipsForSlot(s.provider, s.slug);

  return (
    <>
      <Breadcrumbs items={[{ name: 'Slots', path: '/slots' }, { name: p.name, path: `/providers/${p.slug}` }, { name: s.name, path: url }]} />
      <h1 className="slot-h1">
        {s.name}
        <span className="slot-kicker">{demo ? <> Slot demo · free play &amp; review</> : <> Slot review</>} · {p.name}</span>
      </h1>
      {/* Same field as article:modified_time, JSON-LD dateModified and the sitemap lastmod; bumped only when the content changes. */}
      <p className="muted small slot-updated">Review updated <time dateTime={s.updatedAt}>{fmtDate(s.updatedAt)}</time>.</p>

      <div className="slot-hero">
        <div>
          <DemoEmbed name={s.name} url={s.demoUrl} providerName={p.name} launchPath={`/api/demo/${s.provider}/${s.slug}`} externalUrl={s.demoLink ?? (s.provider === 'push-gaming' && s.demoUrl ? `https://www.pushgaming.com/games/play/${s.slug}.html` : undefined)} image={s.image ?? undefined}
            cta={FEATURES.realMoney && casinos.length ? { slotKey: `${s.provider}/${s.slug}`, casinos: casinos.map((c) => ({ slug: c.slug, name: c.name, geos: c.geos, bonus: c.bonus, terms: c.terms, cta: c.cta, sweeps: c.sweeps, logo: c.logo, logoLight: c.logoLight, badge: c.badge, offer: c.offer, trust: c.trust, rank: c.rank })) } : undefined} />
        </div>
        <aside className="side-card" aria-label={`${s.name} key facts`}>
          {s.rating ? <p><span className="score">{s.rating.toFixed(1)}</span><span className="muted">/10 our score</span></p> : null}
          {process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL ? <VoteButtons id={`${s.provider}/${s.slug}`} name={s.name} /> : null}
          <StatsTable slot={s} provider={p} />
          <div className="cta-stack">
            {FEATURES.realMoney && casinos.length ? <BestCasinoButton casinos={casinos.map((c) => ({ slug: c.slug, name: c.name, geos: c.geos, rank: c.rank }))} label="Play now" src="slot-hero" slot={`${s.provider}/${s.slug}`} /> : null}
            {FEATURES.realMoney && casinos.length > 1 ? <PlayForRealLogos casinos={casinos.filter((c) => c.logo).map((c) => ({ slug: c.slug, name: c.name, logo: c.logo!, logoLight: c.logoLight, geos: c.geos, rank: c.rank }))} slot={`${s.provider}/${s.slug}`} /> : null}
            <FavoriteButton id={`${s.provider}/${s.slug}`} name={s.name} url={url} />
          </div>
          {/* Provenance next to the figures it backs. Only the provider's own game pages are linked (followed editorial sources);
              any other URL (e.g. third-party RTP databases) is shown as plain text so the page never links out to affiliate sites. */}
          <p className="muted small slot-sources" style={{ overflowWrap: 'anywhere' }}>
            Data sources: {(s.sources ?? []).length ? (s.sources ?? []).map((src, i) => (
              <span key={src}>{i ? '; ' : ''}{isProviderUrl(src, p.website) ? <a href={src} target="_blank" rel="noopener">{src}</a> : src}</span>
            )) : 'provider game sheet'}.{' '}
            {s.verified && s.lastVerified ? `Figures last verified ${fmtDate(s.lastVerified)}.` : 'Figures pending editorial verification.'} Spotted an error? <Link href="/contact">Tell us</Link>.
          </p>
        </aside>
      </div>

      {reviewLead ? <p className="review-lead prose" dangerouslySetInnerHTML={{ __html: reviewLead }} /> : null}

      <CasinoModule casinos={casinos} title="Ready to play for real?" context={`slot:${s.slug}`} slotName={s.name} />

      {related.length ? (
        <>
          <div className="section-head"><h2>Play next: slots like {s.name}</h2><Link href={`/providers/${p.slug}`}>All {p.name} slots →</Link></div>
          <SlotRail slots={related} label={`Slots like ${s.name}`} />
        </>
      ) : null}

      <section className="prose" aria-labelledby="review-h">
        <h2 id="review-h">{s.name} slot review</h2>
        <div dangerouslySetInnerHTML={{ __html: reviewHtml }} />

        {s.playNotes ? (
          <div className="notice">
            <strong>From our demo session ({fmtDate(s.playNotes.testedOn)}):</strong> {s.playNotes.spins.toLocaleString()} spins
            {s.playNotes.bonusTriggers != null ? `, ${s.playNotes.bonusTriggers} bonus triggers` : ''}
            {s.playNotes.bestWinX != null ? `, best win ${fmtX(s.playNotes.bestWinX)}` : ''}. {s.playNotes.notes}
            <br /><span className="muted small">A single demo session is a tiny sample and does not reflect the game&apos;s long-term RTP.</span>
          </div>
        ) : null}

        {demo ? (
          <>
            <h2>How to play the {s.name} demo</h2>
            <ol>
              <li>{s.demoUrl && !s.demoLink && s.provider !== 'push-gaming' ? <>Press <strong>Play free demo</strong> at the top of this page. The official {p.name} game loads here, with no sign-up, download or deposit.</> : <>Press <strong>Play free demo on {p.name}</strong> at the top of this page. The official demo opens on the {p.name} website in a new tab, with no sign-up or deposit.</>}</li>
              <li>You start with a play-money balance. Set a stake you would use for real, so the demo shows you realistic swings{s.volatility ? <> for a {VOLATILITY_LABEL[s.volatility].toLowerCase()}-volatility slot</> : null}.</li>
              <li>Play long enough to see the main feature{s.features[0] ? <> – look out for <strong>{s.features[0].name}</strong>{s.features[1] ? <> and <strong>{s.features[1].name}</strong></> : null}</> : null}.{s.mechanics.includes('bonus-buy') ? ' The demo also lets you try the bonus buy with play money, which is the cheapest way to see what the bonus round is really like.' : ''}</li>
              <li>On a phone, tap <strong>Full screen</strong> and turn the phone sideways for the best view.</li>
            </ol>
            <p className="muted small">The {s.name} demo is the provider&apos;s own game with the same features and paytable as the real-money version; only the balance is play money, so demo wins can&apos;t be withdrawn.</p>
          </>
        ) : null}

        {clips.length ? (
          <>
            <h2>{s.name} big win videos</h2>
            <p className="muted small">Played through YouTube and credited to each channel. Streamers often bet large amounts; wins like these are rare. <Link href="/biggest-slot-wins">More verified big wins</Link>.</p>
            <div className="clips">{clips.map((c) => <ClipCard key={c.id} clip={c} host={new URL(SITE.url).hostname} />)}</div>
          </>
        ) : null}

        <h2>{featureHeading(s)}</h2>
        <dl className="feature-list">
          {s.features.map((f) => (<div key={f.name}><dt>{f.name}</dt><dd>{f.description}</dd></div>))}
        </dl>

        <h2>{s.name} RTP, volatility and max win</h2>
        <p>
          <strong>RTP:</strong>{' '}
          {s.rtp == null ? (
            <>{p.name} does not publish an RTP for {s.name} outside the game, and we don&apos;t publish unconfirmed numbers. Open the info screen inside the game to see the RTP of the version you are playing.{' '}</>
          ) : (<>the {s.rtpSource === 'third-party' ? 'return to player reported by independent slot databases' : 'default return to player'} is {fmtRtp(s.rtp)}, meaning that over a very large number of spins the game is designed to
          pay back around {s.rtp.toFixed(1)} units for every 100 wagered. {s.rtpSource === 'third-party' ? `${p.name} has not published this figure itself, so treat it as unconfirmed. ` : ''}{s.rtpVariants?.length ? `It is also offered at ${s.rtpVariants.map(fmtRtp).join(', ')} – a casino running the lowest version keeps noticeably more of every bet.` : 'Some casinos may run a lower configuration; the info screen inside the game shows the exact figure.'}{' '}</>)}
          <Link href="/guides/rtp-explained">How RTP works</Link>.{s.rtp != null && s.rtpSource !== 'third-party' ? <> <Link href={`/tools/slot-cost-calculator?slot=${s.provider}/${s.slug}`}>See what {fmtRtp(s.rtp)} RTP costs per session</Link>. <Link href={`/tools/rtp-comparison?slots=${s.provider}/${s.slug}`}>Compare {s.name}&apos;s RTP with other slots</Link>.</> : null}
        </p>
        {s.volatility ? <p><strong>Volatility:</strong> {volatilityNote(s)}{s.volatilitySource === 'third-party' ? ' This rating comes from independent slot databases rather than the provider.' : ''} <Link href="/guides/slot-volatility-explained">Volatility explained</Link>.</p> : null}
        {s.maxWin ? (
          <p>
            <strong>Max win:</strong> the maximum payout is {fmtX(s.maxWin)} the stake{s.maxWinSource === 'third-party' ? ', as reported by independent slot databases' : ''}.{' '}
            <Link href="/guides/how-max-win-works">What max win really means</Link>.
          </p>
        ) : null}

        <div className="proscons">
          <div className="pros"><h3>Pros</h3><ul>{s.pros.map((x) => <li key={x}>{x}</li>)}</ul></div>
          <div className="cons"><h3>Cons</h3><ul>{s.cons.map((x) => <li key={x}>{x}</li>)}</ul></div>
        </div>
      </section>

      {tryNext.length ? (
        <>
          <div className="section-head"><h2>Try next</h2></div>
          <SlotRail slots={tryNext} label="Try next" />
        </>
      ) : null}

      <Subscribe source={`slot:${s.provider}/${s.slug}`} />

      {/* Internal links kept in one slim row (lists, comparisons and guides are discovered from slot pages) */}
      {series.length || comparisons.length || cats.length || guides.length ? (
        <p className="also-see">
          <span className="also-k">Also see:</span>
          {series.slice(0, 3).map((x) => <Link key={x.slug} href={slotUrl(x)}>{x.name}</Link>)}
          {comparisons.slice(0, 2).map((c) => <Link key={c.slug} href={`/compare/${c.slug}`}>{c.a.slug === s.slug ? `vs ${c.b.name}` : `vs ${c.a.name}`}</Link>)}
          {cats.slice(0, 3).map((c) => <Link key={c.slug} href={`/best/${c.slug}`}>{c.title.replace(/\s+\d{4}$/, '')}</Link>)}
          {guides.slice(0, 2).map((g) => <Link key={g.slug} href={`/guides/${g.slug}`}>{g.title.split(/[:(]/)[0].trim()}</Link>)}
          <Link href={`/providers/${p.slug}`}>All {p.name} slots</Link>
        </p>
      ) : null}

      <FAQ items={autoFaq(s, p.name, series)} title={`${s.name} FAQ`} />

      <JsonLd data={[slotGame(s, p, author, url), webPage(url, `${s.name} slot demo`, abs(`/og/${s.provider}/${s.slug}`), `${s.name} by ${p.name}`)]} />
    </>
  );
}
