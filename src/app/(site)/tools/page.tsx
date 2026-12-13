import Link from 'next/link';
import type { ReactNode } from 'react';
import { buildMetadata } from '@/lib/seo';
import { Breadcrumbs } from '@/components/Breadcrumbs';

export const metadata = buildMetadata({
  title: ['Free Slot Tools: Finder, Cost Calculator, RTP Database & Widget', 'Free Slot Tools', 'Slot Tools'],
  description: 'Free tools for slot players and publishers: find a slot that suits you, see what RTP costs per session, compare slot RTPs, explore volatility in numbers, browse every slot by RTP, and embed slot cards.',
  path: '/tools',
});

const I = {
  finder: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5M8 11h6M11 8v6" /></svg>,
  calc: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M8 7h8M8 12h3M13 12h3M8 16h3M13 16h3" /></svg>,
  db: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><ellipse cx="12" cy="6" rx="7" ry="3" /><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3" /></svg>,
  widget: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m8 8-4 4 4 4M16 8l4 4-4 4M14 5l-4 14" /></svg>,
  compare: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="3" y="4" width="7" height="16" rx="1.5" /><rect x="14" y="4" width="7" height="16" rx="1.5" /><path d="M10 12h4" /></svg>,
  rtp: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3 20h18M6 20v-7M11 20V5M16 20v-10M21 20v-4" /></svg>,
  vol: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M2 12h4l3-7 4 14 3-9 2 4h4" /></svg>,
};

const TOOLS: { href: string; name: string; desc: string; icon: ReactNode; tag: string }[] = [
  { href: '/tools/slot-finder', name: 'Slot finder', desc: 'Three quick questions about volatility, features and theme – get matching slots with free demos.', icon: I.finder, tag: 'For players' },
  { href: '/tools/slot-cost-calculator', name: 'Slot cost calculator', desc: 'Turn RTP into money: the expected cost of a session, and how much more a lower RTP version costs.', icon: I.calc, tag: 'For players' },
  { href: '/tools/rtp-comparison', name: 'Slot RTP comparison', desc: 'Pick up to four slots and compare RTP, house edge, the cost of the same session and every published RTP version side by side.', icon: I.rtp, tag: 'For players' },
  { href: '/tools/volatility-explorer', name: 'Slot volatility explorer', desc: 'What low to very high volatility means in numbers: median max win, hit rate and RTP per level, filterable by studio.', icon: I.vol, tag: 'Data' },
  { href: '/slot-database', name: 'Slot RTP database', desc: 'Every slot in one sortable table with official RTP, volatility and max win. CSV download.', icon: I.db, tag: 'Data' },
  { href: '/compare', name: 'Slot comparisons', desc: 'Side-by-side comparisons of popular slots and their sequels.', icon: I.compare, tag: 'Data' },
  { href: '/widgets', name: 'Slot widget for your site', desc: 'Embed a slot card with official stats and a free-demo button on your blog or stream page.', icon: I.widget, tag: 'For publishers' },
];

export default function ToolsPage() {
  return (
    <>
      <Breadcrumbs items={[{ name: 'Tools', path: '/tools' }]} />
      <h1>Free slot tools</h1>
      <p className="lede">Built on the same official data as our reviews. No sign-up, nothing to install.</p>
      <div className="cards-3 tool-grid">
        {TOOLS.map((t) => (
          <Link key={t.href} href={t.href} className="info-card tool-card">
            <span className="tool-icon">{t.icon}</span>
            <span className="tool-tag">{t.tag}</span>
            <h2 className="h3">{t.name}</h2>
            <p className="muted small">{t.desc}</p>
            <span className="tool-open">Open →</span>
          </Link>
        ))}
      </div>
    </>
  );
}
