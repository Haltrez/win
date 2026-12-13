import Link from 'next/link';
import { notFound } from 'next/navigation';
import { marked } from 'marked';
import { FEATURES } from '@/lib/config';
import { getCasinosForProvider, getProvider, getRelatedSlots, getSlot, slotUrl } from '@/lib/data';
import { abs, buildMetadata, hasDemo } from '@/lib/seo';
import { fmtRelease, fmtRtp, fmtX } from '@/lib/format';
import { DEMO_ONLY, HREFLANG, LOCALES, getSlotTranslation, isLocale, localeSlotUrl, slotLanguages, translatedSlots, type Locale } from '@/lib/i18n';
import { DICT, f, localizeCasino } from '@/lib/i18n-dict';
import { JsonLd } from '@/components/JsonLd';
import { DemoEmbed } from '@/components/DemoEmbed';
import { CasinoModule } from '@/components/CasinoModule';
import { FAQ } from '@/components/FAQ';
import { getLists } from '@/lib/i18n-lists';
import { getCategory, getCategorySlots } from '@/lib/categories';

type Params = { lang: string; provider: string; slot: string };
export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  return LOCALES.flatMap((lang) => translatedSlots(lang).map((s) => ({ lang, provider: s.provider, slot: s.slug })));
}

const OG_LOCALE: Record<Locale, string> = { es: 'es_ES', pt: 'pt_BR', de: 'de_DE', sv: 'sv_SE', tr: 'tr_TR' };

function load(lang: string, provider: string, slot: string) {
  if (!isLocale(lang)) return null;
  const s = getSlot(provider, slot);
  const p = getProvider(provider);
  const tr = getSlotTranslation(lang, provider, slot);
  if (!s || !p || !tr) return null;
  return { lang, s, p, tr, t: DICT[lang] };
}

/** "30 de noviembre de 2026" / "30 Kasım 2026": the slot's date in the page's language (dates are ISO yyyy-mm-dd). */
const fmtDateIn = (iso: string, lang: Locale) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** Every language version of a slot page, for hreflang. */
function languages(s: { provider: string; slug: string }) {
  const out: Record<string, string> = { en: slotUrl(s as never), 'x-default': slotUrl(s as never) };
  for (const l of slotLanguages(s)) out[HREFLANG[l]] = localeSlotUrl(l, s);
  return out;
}

export async function generateMetadata({ params }: { params: Promise<Params> }) {
  const { lang, provider, slot } = await params;
  const d = load(lang, provider, slot);
  if (!d) return {};
  const { s, p, tr, t } = d;
  const v = { name: s.name, provider: p.name, rtp: s.rtp != null ? fmtRtp(s.rtp) : '–', max: s.maxWin ? fmtX(s.maxWin) : '–' };
  const titles = [...(tr.title ? [tr.title] : []), ...t.titleCandidates.filter((c) => s.rtp != null || !c.includes('{rtp}')).map((c) => f(c, v))];
  return buildMetadata({
    title: titles, absoluteTitle: true,
    description: tr.description || f(t.descTemplate, { name: s.name, provider: p.name }),
    path: localeSlotUrl(d.lang, s), type: 'article', modifiedTime: s.updatedAt,
    image: abs(`/og/${s.provider}/${s.slug}`), languages: languages(s), ogLocale: OG_LOCALE[d.lang],
  });
}

export default async function LocalSlotPage({ params }: { params: Promise<Params> }) {
  const { lang, provider, slot } = await params;
  const d = load(lang, provider, slot);
  if (!d) notFound();
  const { s, p, tr, t } = d;
  const casinos = DEMO_ONLY.includes(d.lang) ? [] : getCasinosForProvider(p.slug).map((c) => localizeCasino(c, t));
  const demo = hasDemo(s);
  const vol = s.volatility ? t.vol[s.volatility] ?? s.volatility : null;
  // Similar slots (same scoring as the English rail): pages translated into this language first, then English pages to fill 8 (hrefLang="en", as /{lang}/{list} does).
  const candidates = getRelatedSlots(s, 24).map((x) => ({ s: x, local: Boolean(getSlotTranslation(d.lang, x.provider, x.slug)) }));
  const others = [...candidates.filter((c) => c.local), ...candidates.filter((c) => !c.local)].slice(0, 8);
  const faq = [
    ...(s.rtp != null ? [{ q: f(t.faq.rtpQ, { name: s.name }), a: f(t.faq.rtpA, { name: s.name, x: fmtRtp(s.rtp) }) }] : []),
    ...(s.maxWin ? [{ q: f(t.faq.maxQ, { name: s.name }), a: f(t.faq.maxA, { name: s.name, x: fmtX(s.maxWin) }) }] : []),
    ...(vol ? [{ q: f(t.faq.volQ, { name: s.name }), a: f(t.faq.volA, { name: s.name, provider: p.name, x: vol.toLowerCase() }) }] : []),
    ...(demo ? [{ q: f(t.faq.demoQ, { name: s.name }), a: f(t.faq.demoA, { name: s.name }) }] : []),
    { q: f(t.faq.buyQ, { name: s.name }), a: f(s.mechanics.includes('bonus-buy') ? t.faq.buyYes : t.faq.buyNo, { name: s.name }) },
  ];
  const rows: [string, string][] = [
    [t.stats.provider, p.name], [t.stats.rtp, fmtRtp(s.rtp)], [t.stats.volatility, vol ?? '–'], [t.stats.maxWin, fmtX(s.maxWin)],
    [t.stats.release, fmtRelease(s)],
    ...(s.reels ? [[t.stats.layout, s.reels] as [string, string]] : []),
    ...(s.paylines || s.winType ? [[t.stats.lines, String(s.paylines ?? s.winType)] as [string, string]] : []),
    ...(s.hitRate ? [[t.stats.hitRate, f(t.stats.hitRateVal, { n: s.hitRate })] as [string, string]] : []),
    ...(s.bonusRate ? [[t.stats.bonusFreq, f(t.stats.bonusFreqVal, { n: Math.round(s.bonusRate) })] as [string, string]] : []),
    [t.stats.bonusBuy, s.mechanics.includes('bonus-buy') ? t.stats.bonusBuyYes : t.stats.no],
  ];
  const mechWords = (['free-spins', 'hold-and-win', 'bonus-buy', 'megaways'] as const).filter((m) => s.mechanics.includes(m)).map((m) => t.mech[m]);
  const featureHeading = () => (mechWords.length
    ? f(t.mech.featuresWith, { name: s.name, list: mechWords.length === 1 ? mechWords[0] : `${mechWords.slice(0, -1).join(', ')} ${t.mech.and} ${mechWords[mechWords.length - 1]}` })
    : f(t.slot.featuresH, { name: s.name }));
  const inLists = getLists(d.lang).filter((l) => { const c = getCategory(l.base); return c && getCategorySlots(c).some((x) => x.provider === s.provider && x.slug === s.slug); });
  const crumbs = [{ name: t.home, path: `/${d.lang}` }, { name: s.name, path: localeSlotUrl(d.lang, s) }];

  // Opening paragraph shown under the demo, ahead of the casino block (same split as the English page); not split when the review is one paragraph.
  const reviewHtmlFull = marked.parse(tr.review, { async: false }) as string;
  const leadMatch = /^\s*<p>([\s\S]*?)<\/p>\s*([\s\S]*<p>[\s\S]*)$/.exec(reviewHtmlFull);
  const reviewLead = leadMatch ? leadMatch[1] : null;
  const reviewHtml = leadMatch ? leadMatch[2] : reviewHtmlFull;
  return (
    <>
      <nav aria-label="Breadcrumb" className="crumbs"><ol>{crumbs.map((c, i) => <li key={c.path}>{i < crumbs.length - 1 ? <Link href={c.path}>{c.name}</Link> : <span aria-current="page">{c.name}</span>}</li>)}</ol></nav>
      <h1 className="slot-h1">{s.name}<span className="slot-kicker"> {t.kicker} · {p.name}</span></h1>
      {/* Same field as article:modified_time and the JSON-LD dateModified (updatedAt); the label comes from the dictionary. */}
      <p className="muted small slot-updated">
        {t.slot.updated.split('{x}')[0]}<time dateTime={s.updatedAt}>{fmtDateIn(s.updatedAt, d.lang)}</time>{t.slot.updated.split('{x}')[1]} · <Link href={slotUrl(s)} hrefLang="en">{t.slot.readEnglish}</Link>
      </p>

      <div className="slot-hero">
        <div>
          <DemoEmbed name={s.name} url={s.demoUrl} providerName={p.name} launchPath={`/api/demo/${s.provider}/${s.slug}`} lang={d.lang}
            externalUrl={s.demoLink ?? (s.provider === 'push-gaming' && s.demoUrl ? `https://www.pushgaming.com/games/play/${s.slug}.html` : undefined)} image={s.image ?? undefined}
            t={t.demo} ctaT={{ ...t.cta, playResponsibly: t.casino.playResponsibly }}
            cta={FEATURES.realMoney && casinos.length ? { slotKey: `${s.provider}/${s.slug}`, casinos: casinos.map((c) => ({ slug: c.slug, name: c.name, geos: c.geos, bonus: c.bonus, terms: c.terms, cta: c.cta, sweeps: c.sweeps, logo: c.logo, logoLight: c.logoLight, badge: c.badge, offer: c.offer, trust: c.trust, rank: c.rank })) } : undefined} />
        </div>
        <aside className="side-card" aria-label={s.name}>
          <dl className="stat-tiles">{rows.slice(0, 4).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          <details className="stats-more"><summary>{t.stats.allDetails}</summary>
            <table className="stats"><tbody>{rows.map(([k, v]) => <tr key={k}><th scope="row">{k}</th><td>{v}</td></tr>)}</tbody></table>
          </details>
        </aside>
      </div>

      {reviewLead ? <p className="review-lead prose" dangerouslySetInnerHTML={{ __html: reviewLead }} /> : null}

      {casinos.length ? <CasinoModule casinos={casinos} title={t.casino.title} context={`${d.lang}-slot:${s.slug}`} slotName={s.name} t={{ ...t.casino, topPick: t.offers['Top pick'] ?? 'Top pick' }} /> : null}

      <section className="prose">
        <h2>{f(t.slot.reviewH, { name: s.name })}</h2>
        <div dangerouslySetInnerHTML={{ __html: reviewHtml }} />

        {demo ? (
          <>
            <h2>{f(t.slot.howToH, { name: s.name })}</h2>
            <ol>{t.slot.howTo.map((x) => <li key={x}>{f(x, { name: s.name, provider: p.name })}</li>)}</ol>
            <p className="muted small">{f(t.slot.howToNote, { name: s.name })}</p>
          </>
        ) : null}

        {tr.features.length ? (
          <>
            <h2>{featureHeading()}</h2>
            <dl className="feature-list">{tr.features.map((x) => <div key={x.name}><dt>{x.name}</dt><dd>{x.description}</dd></div>)}</dl>
          </>
        ) : null}

        <h2>{f(t.slot.numbersH, { name: s.name })}</h2>
        {s.rtp != null ? <p>{f(t.slot.rtpText, { x: fmtRtp(s.rtp) })} {t.slot.rtpVersions}</p> : null}
        {vol ? <p>{f(t.slot.volText, { x: vol.toLowerCase() })}</p> : null}
        {s.maxWin ? <p>{f(t.slot.maxText, { x: fmtX(s.maxWin) })}</p> : null}
      </section>

      <FAQ items={faq} title={f(t.slot.faqH, { name: s.name })} />

      {inLists.length ? (
        <section>
          <h2>{t.listsH}</h2>
          <ul className="inline-links">{inLists.map((l) => <li key={l.slug}><Link href={`/${d.lang}/${l.slug}`}>{l.h1}</Link></li>)}</ul>
        </section>
      ) : null}

      {others.length ? (
        <section>
          <h2>{t.slot.relatedH}</h2>
          <ul className="inline-links">{others.map((o) => <li key={`${o.s.provider}/${o.s.slug}`}><Link href={o.local ? localeSlotUrl(d.lang, o.s) : slotUrl(o.s)} {...(o.local ? {} : { hrefLang: 'en' })}>{o.s.name}</Link></li>)}</ul>
        </section>
      ) : null}

      <JsonLd data={[{ '@context': 'https://schema.org', '@type': 'VideoGame', name: s.name, url: abs(localeSlotUrl(d.lang, s)), inLanguage: HREFLANG[d.lang], description: tr.description, ...(s.releaseDate ? { datePublished: s.releaseDate } : {}), dateModified: s.updatedAt, gamePlatform: 'Web browser', author: { '@type': 'Organization', name: p.name }, ...(s.image ? { image: abs(s.image) } : {}) }]} />
    </>
  );
}
