import Link from 'next/link';
import { SITE } from '@/lib/config';
import { buildMetadata } from '@/lib/seo';
import { getSlots } from '@/lib/data';
import { Breadcrumbs } from '@/components/Breadcrumbs';

export const metadata = buildMetadata({ title: 'Advertise: Slot Launch Promotion & Prices', description: `Promote a new slot on ${SITE.name}: sponsored homepage spots from €75, launch articles and monthly studio packages. Always labelled, never tied to reviews.`, path: '/advertise' });

const OFFERS = [
  { name: 'Homepage spot', price: '€75', per: 'for 7 days', subject: 'Homepage spot', points: ['Your game on our homepage', 'Artwork, one line of text and a link', 'Labelled "Sponsored"'] },
  { name: 'Launch package', price: '€200', per: 'per game', subject: 'Launch package', points: ['Homepage spot for 14 days', 'An article about the new game, written by us', 'Both labelled "Sponsored"'] },
  { name: 'Studio partner', price: '€350', per: 'per month', subject: 'Studio partner', points: ['Homepage spot all month', 'Articles for up to 2 new games', 'Change the featured game when you like'] },
];
const mail = (subject: string) => `mailto:${SITE.contacts.partners}?subject=${encodeURIComponent(`${subject} on ${SITE.name}`)}`;

export default function Page() {
  return (
    <>
      <Breadcrumbs items={[{ name: 'Advertise', path: '/advertise' }]} />
      <div className="prose">
        <h1>Advertise on {SITE.name}</h1>
        <p>Launching a new slot? Put it in front of people who come here to try demos. {SITE.name} covers {getSlots().length.toLocaleString('en-US')} slots, with specs taken from the studios themselves.</p>
      </div>
      <section className="cards-3 price-cards" aria-label="Prices">
        {OFFERS.map((o) => (
          <article key={o.name} className="info-card">
            <h2>{o.name}</h2>
            <p className="price-from">From <strong>{o.price}</strong> {o.per}</p>
            <ul>{o.points.map((x) => <li key={x}>{x}</li>)}</ul>
            <a className="btn btn-primary" href={mail(o.subject)}>Get a quote</a>
          </article>
        ))}
      </section>
      <div className="prose">
        <p>The final price depends on your dates, how long the promotion runs and how much writing it needs. Tell us what you are launching and we&apos;ll send a quote.</p>
        <h2>What money can&apos;t buy</h2>
        <p>Reviews are free, and studios can&apos;t pay for one, change a score or buy a place in our &quot;best of&quot; slot lists. Paid spots and articles always say &quot;Sponsored&quot;, and their links are marked <code>rel=&quot;sponsored&quot;</code>. See <Link href="/how-we-review">how we review</Link>.</p>
        <h2>What we need from you</h2>
        <ul>
          <li>Your supplier licence, and the lab that tested the game</li>
          <li>RTP, volatility, max win and grid, published on your own site</li>
          <li>Artwork we are allowed to use</li>
          <li>A demo link that works on other sites, if you want the game playable here</li>
        </ul>
        <p>We don&apos;t promote games aimed at children or unlicensed products.</p>
        <h2>Casinos and other partners</h2>
        <p>Casino placements are priced separately, because they depend on your licence and the countries you accept. Email <a href={mail('Casino placement')}>{SITE.contacts.partners}</a> with both.</p>
        <h2>Free review</h2>
        <p>Want your slot reviewed instead? That costs nothing. Send the official game page to <a href={mail('Slot review')}>{SITE.contacts.partners}</a>. We choose what we cover, and we say what we think.</p>
      </div>
    </>
  );
}
