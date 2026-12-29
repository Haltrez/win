'use client';
import { useEffect, useState } from 'react';
import type { Casino } from '@/lib/types';
import { FEATURES } from '@/lib/config';
import { geoAllowed, geoExcluded, orderCasinos } from '@/lib/geo-match';
import { trustPills } from '@/lib/trust';

/** Interface text; localised pages pass their own (see lib/i18n-dict.ts). */
export type CasinoLabels = { title?: string; getBonus: string; tc: string; checking: string; none: string; partners: string; disclosure: string; note: string; playResponsibly: string; code: string; copy: string; offshoreTitle: string; offshoreText: string; noPartner?: string; showAll?: string; checked?: string; pros?: string; cons?: string; method?: string; checkedOn?: string; unavailable?: string; infoNote?: string; allTitle?: string; allNote?: string; vpn?: string; /** Translated text of the paid top-placement ribbon (localizeCasino translates `badge`), so the first-tile rule below can recognise it. */ topPick?: string };
const EN: CasinoLabels = {
  getBonus: 'Claim bonus', tc: '18+ | T&Cs apply', checking: 'Checking which casinos are available in your country…',
  none: "None of our casino partners accept players from your location, so we don't show offers here. You can still play every slot in free demo mode.",
  partners: 'Our partners', disclosure: 'Affiliate disclosure',
  note: 'Ad · 18+ · We may earn a commission from these links · T&Cs apply ·',
  playResponsibly: 'Play responsibly', code: 'Code', copy: 'Copy promo code {code}',
  offshoreTitle: 'Notice: offshore casinos',
  offshoreText: "The casinos shown here are offshore operators licensed in Curaçao. They are not licensed in your country. Check your local law before playing. If you have self-excluded through a national scheme (such as Spelpaus, OASIS, RGIAJ or BetStop), these casinos do not check it – please don't play.",
  noPartner: "We don't have a licensed partner casino carrying this game yet. You can still play it in free demo mode on this page.",
  unavailable: 'Not available in your country',
  infoNote: 'Shown for information only: these casinos do not accept players from your country, so there are no offers or links for them here.',
  allTitle: 'All our partners', allNote: 'Every casino we work with. Each casino only accepts players from certain countries, so some of these links won\'t open an offer where you are.', vpn: 'VPN-friendly',
  checked: 'What we checked', pros: 'Good', cons: 'Watch out for', method: 'How we rate casinos', checkedOn: 'Facts checked {date} on the operator\'s site and the regulator\'s register.',
};
/** Visitors from these countries see the offshore notice (our partners are not licensed there). */
// Switched off by the owner (Nov 2026). To show the notice again, list countries, e.g. ['ES', 'DE', 'SE', 'GR', 'CY'].
const OFFSHORE_COUNTRIES: string[] = [];
/** What each ribbon means – shown on hover so a badge is never mistaken for a rating. */
const BADGE_HELP: Record<string, string> = { 'Top pick': 'Featured partner: a paid top placement, chosen from casinos we have checked', Exclusive: 'Exclusive bonus with our promo code', Popular: 'Most clicked by our visitors this month' };
/** The ribbon that means "paid top placement". It is only true on the first tile, so it is hidden wherever a per-geo `rank` puts another casino above it. */
const TOP_PLACEMENT_BADGE = 'Top pick';
/** Button copy carries the value: "Get up to $700" beats "Claim bonus". */
function ctaFor(title: string | undefined, fallback: string): string {
  if (!title || !/\d/.test(title)) return fallback;
  const t = title.replace(/^Up to/i, 'up to');
  return `Get ${t}`;
}

function readGeo(): string | null {
  const m = document.cookie.match(/(?:^|; )geo=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : null;
}

/** Geo-aware partner table. Filters to operators licensed for the visitor's country (cookie set by proxy.ts). */
export function CasinoModuleClient({ casinos, title, context, slotName, t, all }: { casinos: Casino[]; title: string; context: string; slotName?: string; t?: Partial<CasinoLabels>; all?: boolean }) {
  const L = { ...EN, ...t };
  const [geo, setGeo] = useState<string | null>(null);
  const enabled = FEATURES.realMoney;
  const [ready, setReady] = useState(false);
  const [showAll, setShowAll] = useState(false);
  useEffect(() => { setGeo(readGeo()); setReady(true); }, []);
  const region = geo?.split('-')[0];
  // Offers are shown only once the visitor's country is known and a casino accepts it – never by default.
  const allowed = !FEATURES.geoFilter ? casinos.filter((c) => !geoExcluded(c.geos, region, geo)) : ready && geo ? casinos.filter((c) => geoAllowed(c.geos, region, geo)) : [];
  // Per-geo placement (`rank`) is applied only once the cookie has been read, so the first client render equals the server HTML (default order).
  const list = ready && geo ? orderCasinos(allowed, region, geo) : allowed;
  // Info-only cards: global brands that exclude this visitor's country fill the row up to 3 – logo and facts, no offer, no link.
  const info = ready && geo && !all ? casinos.filter((c) => c.geos.includes('*') && !list.includes(c)).slice(0, Math.max(0, 3 - list.length)) : [];
  // "All our partners" (casinos/bonuses pages): every brand as a full card; the ones that don't accept this country get a greyed button instead of a link.
  const rest = all ? casinos.filter((c) => !list.includes(c)) : [];
  if (!enabled) return null;
  const isTopPlacement = (badge: string) => badge === TOP_PLACEMENT_BADGE || badge === L.topPick;
  const bonusFor = (c: Casino) => (geo && c.bonus[geo]) || (region && c.bonus[region]) || c.bonus.default;
  const offerFor = (c: Casino) => (geo && c.offer?.[geo]) || (region && c.offer?.[region]) || c.offer?.default || { title: bonusFor(c) };

  return (
    <section className="casinos" aria-labelledby={`cas-${context}`}>
      <h2 id={`cas-${context}`}>{title}</h2>
      {casinos.length === 0 ? (
        <p className="muted">{L.noPartner}</p>
      ) : FEATURES.geoFilter && !ready ? (
        <ol className="casino-grid collapsed casino-skel" aria-busy="true"><li><span className="sr-only">{L.checking}</span></li><li /><li /></ol>
      ) : list.length === 0 && info.length === 0 ? (
        <>
          <p className="muted">{geo ? L.none : "We couldn't detect your country, so we're not showing casino offers. You can still play every slot in free demo mode."}</p>
          <p className="muted small">{L.partners}: {casinos.map((c) => c.name).join(' · ')}. <a href="/affiliate-disclosure">{L.disclosure}</a></p>
        </>
      ) : (
        <>
        {region && OFFSHORE_COUNTRIES.includes(region) ? (
          <div className="notice offshore-notice" role="note"><strong>{L.offshoreTitle}</strong> {L.offshoreText}</div>
        ) : null}
        {list.length === 0 ? <p className="muted">{L.none}</p> : null}
        <ol className={`casino-grid${showAll || list.length <= 4 ? '' : ' collapsed'}`}>
          {list.map((c, i) => {
            const o = offerFor(c);
            return (
              <li key={c.slug} id={c.slug} className="casino-tile">
                {c.badge && !(i > 0 && isTopPlacement(c.badge)) ? <span className="casino-ribbon" title={BADGE_HELP[c.badge] ?? c.badge}>{c.badge}</span> : null}
                <a className="casino-tile-link" href={`/casinos/${c.slug}`} aria-label={`${c.name} bonus and review`}>
                  <div className={`casino-tile-logo${c.logoLight ? ' light' : ''}`}>
                    {c.logo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={c.logo} alt={`${c.name} logo`} width={160} height={48} />
                    ) : <strong>{c.name}</strong>}
                  </div>
                  <p className="casino-offer">{o.title}</p>
                  {o.sub ? <p className="casino-offer-sub">{o.sub}</p> : null}
                </a>
                {c.trust ? <ul className="casino-trust">{trustPills(c.trust).map((p) => <li key={p} className={p.startsWith('+') ? 'pos' : undefined}>{p.replace(/^\+/, '')}</li>)}</ul> : c.facts?.length ? <p className="casino-facts">{c.facts.join(' · ')}</p> : null}
                {c.promoCode ? <PromoCode code={c.promoCode} label={L.code} copyLabel={L.copy} /> : null}
                <a className={`btn ${i === 0 ? 'btn-primary' : 'btn-outline'} casino-get`} href={`/go/${c.slug}?src=${encodeURIComponent(context)}&pos=${i + 1}`} rel="sponsored nofollow noopener" target="_blank" data-event="affiliate_click">
                  {c.cta ?? ctaFor(o.title, L.getBonus)}
                </a>
                <p className="casino-tc">{L.tc}</p>
                {c.trust || c.cons?.length ? (
                  <details className="casino-checked">
                    <summary>{L.checked}</summary>
                    {c.pros?.length ? <p><strong>{L.pros}:</strong> {c.pros.join(' · ')}</p> : null}
                    {c.cons?.length ? <p><strong>{L.cons}:</strong> {c.cons.join(' · ')}</p> : null}
                    {c.trust?.minDeposit || c.trust?.maxCashout ? <p>{[c.trust.minDeposit ? `Min deposit ${c.trust.minDeposit}` : '', c.trust.maxCashout ? `Max bonus cashout ${c.trust.maxCashout}` : ''].filter(Boolean).join(' · ')}</p> : null}
                    {c.trust?.payments?.length || c.trust?.support || c.trust?.kyc ? <p>{[c.trust.payments?.length ? `Payments: ${c.trust.payments.join(', ')}` : '', c.trust.kyc ? `ID check: ${c.trust.kyc}` : '', c.trust.support ? `Support: ${c.trust.support}` : ''].filter(Boolean).join(' · ')}</p> : null}
                    <p className="small">{c.trust?.checked ? (L.checkedOn ?? '').replace('{date}', c.trust.checked) + ' ' : ''}<a href="/how-we-review">{L.method}</a></p>
                  </details>
                ) : null}
              </li>
            );
          })}
          {info.map((c) => (
            <li key={c.slug} className="casino-tile casino-info">
              <div className={`casino-tile-logo${c.logoLight ? ' light' : ''}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {c.logo ? <img src={c.logo} alt={`${c.name} logo`} width={160} height={48} loading="lazy" /> : <strong>{c.name}</strong>}
              </div>
              <p className="casino-offer">{c.name}</p>
              {c.trust ? <ul className="casino-trust">{trustPills(c.trust).filter((p) => !/wager/i.test(p)).map((p) => <li key={p} className={p.startsWith('+') ? 'pos' : undefined}>{p.replace(/^\+/, '')}</li>)}</ul> : null}
              <p className="casino-unavail">{L.unavailable}</p>
            </li>
          ))}
        </ol>
        {info.length ? <p className="muted small">{L.infoNote}</p> : null}
        {all && rest.length ? (
          <>
            <h3 className="casinos-all-h">{L.allTitle}</h3>
            <p className="muted small">{L.allNote}</p>
            <ol className="casino-grid casino-grid-all">
              {rest.map((c) => {
                const o = c.offer?.default || { title: c.bonus.default };
                return (
                  <li key={c.slug} id={`all-${c.slug}`} className="casino-tile casino-off">
                    <a className="casino-tile-link" href={`/casinos/${c.slug}`} aria-label={`${c.name} bonus and review`}>
                      <div className={`casino-tile-logo${c.logoLight ? ' light' : ''}`}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {c.logo ? <img src={c.logo} alt={`${c.name} logo`} width={160} height={48} loading="lazy" /> : <strong>{c.name}</strong>}
                      </div>
                      <p className="casino-offer">{o.title}</p>
                      {o.sub ? <p className="casino-offer-sub">{o.sub}</p> : null}
                    </a>
                    {c.trust ? <ul className="casino-trust">{trustPills(c.trust).map((p) => <li key={p} className={p.startsWith('+') ? 'pos' : undefined}>{p.replace(/^\+/, '')}</li>)}</ul> : null}
                    {!c.sweeps && !c.vpnForbidden ? <p className="casino-vpn">★ {L.vpn}</p> : null}
                    <a className="btn btn-primary casino-get" href={`/go/${c.slug}?src=all-partners`} rel="sponsored nofollow noopener" target="_blank" data-event="affiliate_click">{c.cta ?? ctaFor(o.title, L.getBonus)}</a>
                    <p className="casino-unavail-line">{L.unavailable}</p>
                  </li>
                );
              })}
            </ol>
          </>
        ) : null}
        {!showAll && list.length > 4 ? <button type="button" className="btn btn-ghost casino-more" onClick={() => setShowAll(true)}>{(L.showAll ?? 'Show all {n} casinos').replace('{n}', String(list.length))}</button> : null}
        </>
      )}
      <p className="muted small">
        {L.note} <a href="/responsible-gambling">{L.playResponsibly}</a>.
        {casinos.some((c) => c.placeholder) ? ' [Placeholder partners – replace in content/casinos.json before launch.]' : ''}
      </p>
    </section>
  );
}

/** Promo code with one-tap copy (falls back to plain text if the clipboard isn't available). */
function PromoCode({ code, label, copyLabel }: { code: string; label: string; copyLabel: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="casino-code"
      aria-label={copyLabel.replace('{code}', code)}
      onClick={() => {
        try { navigator.clipboard?.writeText(code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }); } catch {}
      }}
    >
      {label}: <strong>{code}</strong> <span aria-hidden>{copied ? '✓' : '⧉'}</span>
    </button>
  );
}
