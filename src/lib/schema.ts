import { SITE } from './config';
import { abs } from './seo';
import { fmtX } from './format';
import type { Author, Guide, Provider, Slot } from './types';

export type Crumb = { name: string; path: string };

export const organization = () => ({
  '@context': 'https://schema.org',
  '@type': 'Organization',
  '@id': `${SITE.url}/#organization`,
  name: SITE.name,
  url: SITE.url,
  logo: `${SITE.url}/brand/scatterdrop-mark.png`,
  email: SITE.contacts.hello,
  contactPoint: [
    { '@type': 'ContactPoint', contactType: 'partnerships', email: SITE.contacts.partners },
    { '@type': 'ContactPoint', contactType: 'press', email: SITE.contacts.press },
    { '@type': 'ContactPoint', contactType: 'customer support', email: SITE.contacts.hello },
  ],
});

/** WebPage node naming the page's share image as its primary image (same URL as og:image). */
export const webPage = (path: string, name: string, image: string, alt?: string) => ({
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  '@id': `${abs(path)}#webpage`,
  url: abs(path),
  name,
  isPartOf: { '@id': `${SITE.url}/#website` },
  primaryImageOfPage: { '@type': 'ImageObject', url: image, width: 1200, height: 630, ...(alt ? { caption: alt } : {}) },
  image: { '@type': 'ImageObject', url: image, width: 1200, height: 630 },
});

export const website = () => ({
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  '@id': `${SITE.url}/#website`,
  name: SITE.name,
  alternateName: [SITE.name.replace(/\s+/g, ''), new URL(SITE.url).hostname.replace(/^www\./, '')],
  url: SITE.url,
  publisher: { '@id': `${SITE.url}/#organization` },
  potentialAction: { '@type': 'SearchAction', target: `${SITE.url}/slots?q={search_term_string}`, 'query-input': 'required name=search_term_string' },
});

export const breadcrumbs = (items: Crumb[]) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: abs(c.path) })),
});

export const faqPage = (faq: { q: string; a: string }[]) => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
});

const authorNode = (a: Author) => ({ '@type': 'Organization', name: a.name, url: `${SITE.url}/about` });

/** Game + editorial Review. No AggregateRating (we have no user ratings) – avoids self-serving review issues. */
export const slotGame = (s: Slot, p: Provider, a: Author, url: string) => ({
  '@context': 'https://schema.org',
  '@type': 'VideoGame',
  '@id': `${abs(url)}#game`,
  name: s.name,
  url: abs(url),
  description: `${s.name} is a ${p.name} online slot${s.rtp != null ? ` with ${s.rtp}% RTP` : ''}${s.maxWin ? `${s.rtp != null ? ' and' : ' with'} a ${fmtX(s.maxWin)} max win` : ''}.${s.demoUrl || s.demoLink ? ' Free demo available.' : ''}`,
  ...(s.releaseDate ? { datePublished: s.releaseDate } : {}),
  // Same field as article:modified_time, the sitemap lastmod and the visible "Review updated" line.
  dateModified: s.updatedAt,
  inLanguage: 'en',
  image: [{ '@type': 'ImageObject', url: abs(`/og/${s.provider}/${s.slug}`), width: 1200, height: 630 }, ...(s.image ? [abs(s.image)] : [])],
  genre: ['Online slot', ...s.themes],
  gamePlatform: 'Web browser',
  applicationCategory: 'Game',
  operatingSystem: 'Any',
  ...(s.demoUrl || s.demoLink ? { playMode: 'SinglePlayer', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR', availability: 'https://schema.org/InStock', description: `Free ${s.name} demo` } } : {}),
  gameItem: s.features.map((f) => ({ '@type': 'Thing', name: f.name })),
  author: { '@type': 'Organization', name: p.name, url: p.website },
  publisher: { '@type': 'Organization', name: p.name },
  audience: { '@type': 'PeopleAudience', suggestedMinAge: 18 },
  ...(s.rating
    ? {
        review: {
          '@type': 'Review',
          author: authorNode(a),
          publisher: { '@id': `${SITE.url}/#organization` },
          // Published when the page was added to the site; modified = the slot's updatedAt (only bumped on real content changes).
          datePublished: s.addedAt && s.addedAt <= s.updatedAt ? s.addedAt : s.updatedAt,
          dateModified: s.updatedAt,
          reviewBody: s.review.split('\n')[0],
          reviewRating: { '@type': 'Rating', ratingValue: s.rating, bestRating: 10, worstRating: 1 },
          positiveNotes: { '@type': 'ItemList', itemListElement: s.pros.map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x })) },
          negativeNotes: { '@type': 'ItemList', itemListElement: s.cons.map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x })) },
        },
      }
    : {}),
});

export const itemList = (name: string, items: { name: string; path: string }[]) => ({
  '@context': 'https://schema.org',
  '@type': 'ItemList',
  name,
  numberOfItems: items.length,
  itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, url: abs(it.path), name: it.name })),
});

export const article = (g: Guide, a: Author) => ({
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline: g.title,
  description: g.description,
  datePublished: g.publishedAt,
  dateModified: g.updatedAt,
  author: authorNode(a),
  publisher: { '@id': `${SITE.url}/#organization` },
  mainEntityOfPage: abs(`/guides/${g.slug}`),
  image: { '@type': 'ImageObject', url: abs(`/og/guide/${g.slug}?v=3`), width: 1200, height: 630 },
});
