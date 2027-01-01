/**
 * Feature switches. realMoney=false hides every casino listing, real-money CTA, affiliate disclosure,
 * the /casinos, /go and /affiliate-disclosure routes and their sitemap entries. Flip to true when
 * licensed partners are in place.
 */
export const FEATURES = {
  realMoney: process.env.NEXT_PUBLIC_REAL_MONEY !== '0', // on by default; set NEXT_PUBLIC_REAL_MONEY=0 to switch off
  /** Owner's choice: offers shown in every country. Set NEXT_PUBLIC_GEO_FILTER=1 to show each casino only where it accepts players. */
  geoFilter: process.env.NEXT_PUBLIC_GEO_FILTER === '1',
} as const;

export const SITE = {
  name: process.env.NEXT_PUBLIC_SITE_NAME || 'Scatter Drop',
  url: (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.scatterdrop.com').replace(/\/$/, ''),
  tagline: 'Free slot demos, honest reviews and verified slot data',
  description:
    'Play free slot demos from official providers and read independent reviews with RTP, volatility and max win data. No sign-up, no deposit, 18+ only.',
  locale: 'en',
  /** Web3Forms access key for the contact form (public by design – it only lets the form deliver to the owner's inbox; the address itself is never exposed). Empty = form shows a 'not available yet' note. */
  contactFormKey: 'c147b0c2-dc58-4382-a74d-981f4b7ffdb4', // Web3Forms public access key (safe in client code)
  /** X/Twitter handle for twitter:site, e.g. "@scatterdrop". Left empty until the account exists. */
  twitter: process.env.NEXT_PUBLIC_TWITTER_HANDLE || undefined,
  noindex: process.env.NEXT_PUBLIC_NOINDEX === '1',
  /** Minimum slots before a category page is indexable (thin-content guard). */
  minCategorySize: 6,
  /** Google Analytics 4 measurement ID (public by design). Empty = GA off. NEXT_PUBLIC_GA4_ID overrides it. */
  ga4: process.env.NEXT_PUBLIC_GA4_ID || 'G-3LP5Z5DEY4',
  /** Role addresses on the domain (Namecheap Private Email aliases). Never a personal address. */
  contacts: { partners: 'partners@scatterdrop.com', press: 'press@scatterdrop.com', hello: 'hello@scatterdrop.com' },
  /** Year used in "best X slots [year]" titles. Computed at build time. */
  /** Fixed at build time (next.config.ts), never read from the visitor's clock. */
  year: Number(process.env.BUILD_YEAR) || new Date().getFullYear(),
} as const;

export const RG = {
  minAge: 18,
  resources: [
    { name: 'BeGambleAware (UK)', url: 'https://www.begambleaware.org/' },
    { name: 'GAMSTOP self-exclusion (UK)', url: 'https://www.gamstop.co.uk/' },
    { name: 'GamCare helpline (UK)', url: 'https://www.gamcare.org.uk/' },
    { name: 'Gamblers Anonymous', url: 'https://www.gamblersanonymous.org/' },
    { name: '1-800-GAMBLER (US)', url: 'https://www.1800gambler.net/' },
    { name: 'Spelpaus self-exclusion (SE)', url: 'https://www.spelpaus.se/' },
    { name: 'OASIS self-exclusion (DE)', url: 'https://www.oasis-spielerschutz.de/' },
    { name: 'ConnexOntario (CA-ON)', url: 'https://www.connexontario.ca/' },
    { name: 'Gambling Help Online (AU)', url: 'https://www.gamblinghelponline.org.au/' },
    { name: 'Gambling Therapy (international)', url: 'https://www.gamblingtherapy.org/' },
  ],
} as const;

const ALL_NAV = [
  { href: '/slots', label: 'Slots' },
  { href: '/table-games', label: 'Table games' },
  { href: '/best', label: 'Best slots' },
  { href: '/best/new-slots', label: 'New' },
  { href: '/bonuses', label: 'Bonuses', realMoney: true },
  { href: '/guides', label: 'Guides', menu: [
    { href: '/guides', label: 'All guides' },
    { href: '/tools', label: 'Tools' },
    { href: '/providers', label: 'Providers' },
    { href: '/slot-database', label: 'Slot RTP database' },
    { href: '/compare', label: 'Slot comparisons' },
    { href: '/glossary', label: 'Glossary' },
  ] },
] as const;

/** Right-hand header button (hidden when real-money features are off). */
export const NAV_CTA = { href: '/casinos', label: 'Casinos' } as const;

export const NAV = ALL_NAV.filter((n) => !('realMoney' in n) || FEATURES.realMoney);

/** Small guide artwork for cards (src/app/og/guide/[slug]/card). Bump the version when the artwork changes. */
export const guideArt = (slug: string) => `/og/guide/${slug}/card?v=1`;
