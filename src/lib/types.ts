export type Volatility = 'low' | 'medium-low' | 'medium' | 'medium-high' | 'high' | 'very-high';

/** Mechanic / feature tags. Category pages are built from these, so keep the vocabulary controlled. */
export type Mechanic =
  | 'megaways' | 'cluster-pays' | 'scatter-pays' | 'pay-anywhere' | 'ways' | 'paylines'
  | 'bonus-buy' | 'free-spins' | 'multipliers' | 'tumble' | 'sticky-wilds' | 'expanding-wilds'
  | 'walking-wilds' | 'hold-and-win' | 'xways' | 'xnudge' | 'xbomb' | 'cascades' | 'gamble'
  | 'progressive-multiplier' | 'expanding-symbols' | 'money-collect' | 'jackpot' | 'respins'
  | 'infectious-wilds' | 'reel-modifiers' | 'grid-expansion' | 'ante-bet';

export type Theme =
  | 'mythology' | 'egypt' | 'western' | 'fruit' | 'candy' | 'fishing' | 'animals' | 'horror'
  | 'adventure' | 'fantasy' | 'space' | 'classic' | 'asian' | 'crime' | 'pirates' | 'music'
  | 'irish' | 'dogs' | 'gems' | 'history' | 'sci-fi' | 'food';

export interface Slot {
  slug: string;
  name: string;
  provider: string; // provider slug
  /** Default (highest) published RTP in %. Operators may run lower configurations. null = not published / not confirmed. */
  rtp: number | null;
  /** 'third-party': RTP not published by the provider; taken from two independent third-party databases that agree. */
  rtpSource?: 'provider' | 'third-party';
  /** Other RTP configurations the provider offers operators. */
  rtpVariants?: number[];
  /** 'third-party': not published by the provider; two independent slot databases agree. */
  volatilitySource?: 'third-party';
  /** 'third-party': not published by the provider; two independent slot databases agree. */
  maxWinSource?: 'third-party';
  /** Provider-published volatility. null = not published by the provider (never guessed). */
  volatility: Volatility | null;
  /** Max win as a multiple of the base stake. null = not published by the provider. */
  maxWin: number | null;
  /** ISO yyyy-mm-dd. With releaseDatePrecision 'month' only year+month are known. null = unknown. */
  releaseDate: string | null;
  releaseDatePrecision?: 'day' | 'month';
  reels?: string; // e.g. "6x5", "5x3"
  paylines?: string; // e.g. "Pay anywhere", "20", "117,649 ways"
  minBet?: number;
  maxBet?: number;
  hitFrequency?: number; // %
  /** Win structure as published by the provider, e.g. "20 lines", "Cluster pays". */
  winType?: string;
  /** Average spins per winning spin, as published by the provider (e.g. BGaming "Hit Rate"). */
  hitRate?: number;
  /** Average spins per free-spins/bonus trigger, as published by the provider (e.g. BGaming "FS Rate"). */
  bonusRate?: number;
  mechanics: Mechanic[];
  themes: Theme[];
  /** Human-readable feature list shown on the page. */
  features: { name: string; description: string }[];
  /** Short original editorial review (Markdown allowed). 120+ words recommended. */
  review: string;
  /** Notes from the reviewer's own demo session. Only rendered when present – never fabricated. */
  playNotes?: { spins: number; bonusTriggers?: number; bestWinX?: number; notes: string; testedOn: string };
  pros: string[];
  cons: string[];
  /** Official provider demo URL. MUST be on the provider's allowlisted demo domains. */
  demoUrl?: string | null;
  image?: string | null;
  /** Editorial score out of 10. */
  rating?: number;
  related?: string[]; // slot slugs (same or other providers)
  /** Curated "Try next" picks (slot slugs, any provider): a second rail on the English page for pages we want to push. Rendered only when non-empty. */
  tryNext?: string[];
  faq?: { q: string; a: string }[];
  /** Data provenance */
  sources?: string[];
  lastVerified?: string | null;
  verified?: boolean;
  updatedAt: string;
  /** Official provider page with the free demo, when the provider doesn't allow embedding (opens in a new tab). */
  demoLink?: string;
  /** Date the slot was added to the site (drives /new and the RSS feed). */
  addedAt?: string;
  author: string;
}

export interface Provider {
  slug: string;
  name: string;
  founded?: number;
  headquarters?: string;
  licenses: string[];
  website: string;
  /** Hostnames allowed for demo embeds from this provider (official demo servers only). */
  demoDomains: string[];
  description: string;
  signatureMechanics?: string[];
  tier: 1 | 2 | 3;
  /** Official logo in public/providers (white or colour version for dark backgrounds). */
  logo?: string;
  /** Logo is dark – invert it on the dark logo plate. */
  logoInvert?: boolean;
}

export interface Casino {
  slug: string;
  name: string;
  /** Official logo in /public/casinos (shown on a dark plate). */
  logo?: string;
  /** The logo is dark artwork: show it on a white plate instead. */
  /** One-line facts shown on the card (licence, payments): plain, verifiable. */
  facts?: string[];
  /** Button text override (e.g. 'Play for free' for sweepstakes brands whose rules forbid 'bonus'). */
  cta?: string;
  /** Sweepstakes/social brand: pop-up and cards avoid real-money wording. */
  sweeps?: boolean;
  logoLight?: boolean;
  /** The operator's terms forbid VPN use (e.g. Stake ToS 14.4): never show the "VPN-friendly" label. */
  vpnForbidden?: boolean;
  /** Promo code from the affiliate manager, shown on the tile with a copy button. */
  promoCode?: string;
  /** Short ribbon on the casino tile, e.g. "Exclusive". Keep it true. */
  badge?: string;
  /** Tile offer per geo or "default": big headline + small line. Falls back to `bonus`. */
  offer?: Record<string, { title: string; sub?: string }>;
  /** Licences held, e.g. "UKGC 00000", "MGA/B2C/000/0000". Verify before publishing. */
  licenses: string[];
  /** ISO-3166 alpha-2 countries where the operator is licensed AND you hold an affiliate agreement. "*" = every country. */
  geos: string[];
  /** Affiliate tracking URLs per geo; "default" used when geo allowed but no specific link. */
  links: Record<string, string>;
  bonus: Record<string, string>; // per geo or "default"
  terms: string; // short significant terms – required for UK/compliance
  minDeposit?: string;
  wagering?: string;
  providers: string[]; // provider slugs available at the casino
  /**
   * Manual default order, not a displayed score: getCasinos() sorts by rating descending, so a higher value lists the
   * casino earlier on every page (the server HTML and visitors whose country is unknown always see this order).
   */
  rating: number;
  /**
   * Per-geo placement, applied in the browser once the visitor's country is known. Keys are "default" or a geo key as
   * used by bonus/offer ("TR", "CA", "CA-ON", "US-NJ"); lookup is full geo ("CA-ON") -> country ("CA") -> "default".
   * Lower number = higher. Any ranked casino is placed above every unranked one – a lone `"default": 2` lists that casino
   * first, not second; numbers only order ranked casinos among themselves, equal numbers keep the rating order.
   */
  rank?: Record<string, number>;
  pros: string[];
  /** Honest drawbacks, shown under "What we checked". Keep them factual. */
  cons?: string[];
  /** Verified facts from the operator's own site or the regulator's register – shown as a trust strip. */
  trust?: TrustFacts;
  placeholder?: boolean;
}

export interface TrustFacts {
  /** Regulator short name, e.g. "MGA", "Curaçao (CGA)", "Anjouan". */
  regulator?: string;
  /** Licence number as published. */
  licenceNo?: string;
  /** Year the casino launched. */
  since?: number;
  /** Withdrawal time as stated by the operator, e.g. "Crypto within 1 hour". */
  payout?: string;
  payments?: string[];
  support?: string;
  /** When identity verification is required, as stated in the operator's terms, e.g. "Before the first withdrawal". */
  kyc?: string;
  /** Welcome bonus wagering as stated in the bonus terms, e.g. "40x bonus". */
  wagering?: string;
  minDeposit?: string;
  maxCashout?: string;
  /** ISO date we last checked these facts. */
  checked?: string;
}

export interface Author {
  slug: string;
  name: string;
  role: string;
  bio: string;
  sameAs?: string[];
}

export interface Guide {
  slug: string;
  title: string;
  /** Shorter title for search results when `title` is too long (~60 chars max). */
  metaTitle?: string;
  description: string;
  category: 'basics' | 'strategy' | 'mechanics' | 'responsible-gambling' | 'regional' | 'providers' | 'comparisons';
  author: string;
  publishedAt: string;
  updatedAt: string;
  faq?: { q: string; a: string }[];
  relatedCategories?: string[];
  relatedSlots?: string[];
  /** Show partner cards on the guide: 'sweeps' = US sweepstakes brands only (they stay hidden outside the US). */
  casinos?: 'sweeps' | 'all';
  /** Official artwork for the thumbnail (path under /public); slot collage otherwise. */
  image?: string;
  imageCredit?: string;
  html: string;
  readingMinutes: number;
}

export interface CategoryDef {
  slug: string;
  title: string; // H1 (year appended automatically when `yearly`)
  /** Title candidates, most descriptive first (see fitTitle). */
  metaTitle: string[];
  metaDescription: string;
  intro: string;
  /** Selection rule */
  filter: (s: Slot) => boolean;
  sort?: (a: Slot, b: Slot) => number;
  yearly?: boolean;
  group: 'max-win' | 'volatility' | 'mechanics' | 'themes' | 'rtp' | 'release' | 'style';
  relatedGuides?: string[];
  faq?: { q: string; a: string }[];
}
