import { ImageResponse } from 'next/og';
import { getGuide, getGuides } from '@/lib/data';
import { OG, OG_HEADERS, ogFonts } from '@/lib/og';

/** 1200x630 thumbnail per guide: dark card, green accent, category label, title and a topic glyph. Used on guide cards, as the share image and in the Article schema. */
export const runtime = 'nodejs';
export const revalidate = 604800;
export const dynamicParams = true;
export function generateStaticParams() { return getGuides().map((g) => ({ slug: g.slug })); }

const G = '#4BB543';
const LABEL: Record<string, string> = { basics: 'Slot basics', mechanics: 'Mechanics explained', strategy: 'Bankroll & strategy', 'responsible-gambling': 'Responsible gambling', regional: 'By country', providers: 'Studios', comparisons: 'Comparisons' };

/** A simple glyph per category so thumbnails differ at a glance. */
function Glyph({ cat }: { cat: string }) {
  const s = { display: 'flex' } as const;
  switch (cat) {
    case 'mechanics': return <div style={{ ...s, flexWrap: 'wrap', width: 170, gap: 10 }}>{Array.from({ length: 9 }, (_, i) => <div key={i} style={{ display: 'flex', width: 50, height: 50, background: i === 4 ? G : 'rgba(255,255,255,.08)', border: `2px solid ${i === 4 ? G : 'rgba(255,255,255,.14)'}` }} />)}</div>;
    case 'strategy': return <div style={{ ...s, alignItems: 'flex-end', gap: 12, height: 170 }}>{[60, 95, 75, 130, 170].map((h, i) => <div key={i} style={{ display: 'flex', width: 28, height: h, background: i === 4 ? G : 'rgba(255,255,255,.12)' }} />)}</div>;
    case 'responsible-gambling': return <div style={{ ...s, width: 170, height: 170, border: `10px solid ${G}`, borderRadius: 999, alignItems: 'center', justifyContent: 'center', fontSize: 72, fontWeight: 800, color: G, fontFamily: 'Sora' }}>18+</div>;
    case 'regional': return <div style={{ ...s, width: 170, height: 170, border: `6px solid rgba(255,255,255,.14)`, borderRadius: 999, alignItems: 'center', justifyContent: 'center' }}><div style={{ display: 'flex', width: 80, height: 80, background: G, borderRadius: 999 }} /></div>;
    case 'comparisons': return <div style={{ ...s, gap: 14 }}><div style={{ display: 'flex', width: 78, height: 170, background: 'rgba(255,255,255,.1)' }} /><div style={{ display: 'flex', width: 78, height: 170, background: G }} /></div>;
    case 'providers': return <div style={{ ...s, width: 170, height: 170, alignItems: 'center', justifyContent: 'center', fontSize: 110, fontWeight: 800, color: G, fontFamily: 'Sora' }}>S</div>;
    default: return <div style={{ ...s, width: 170, height: 170, alignItems: 'center', justifyContent: 'center', fontSize: 96, fontWeight: 800, color: G, fontFamily: 'Sora' }}>%</div>;
  }
}

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const g = getGuide(slug);
  if (!g) return new Response('Not found', { status: 404 });
  const title = g.title.length > 80 ? g.title.slice(0, 77).replace(/\s+\S*$/, '') + '…' : g.title;
  const size = title.length > 60 ? 44 : title.length > 40 ? 52 : 60;
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', background: 'linear-gradient(135deg, #111823 0%, #0b0f17 100%)', color: '#fff', fontFamily: 'Inter', position: 'relative' }}>
        <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 14, background: G, display: 'flex' }} />
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '60px 70px 60px 84px', width: 840 }}>
          <div style={{ display: 'flex', fontSize: 22, fontWeight: 600, letterSpacing: 4, color: G, textTransform: 'uppercase' }}>{LABEL[g.category] ?? 'Guide'}</div>
          <div style={{ display: 'flex', marginTop: 18, fontSize: size, lineHeight: 1.12, fontWeight: 800, fontFamily: 'Sora', letterSpacing: -1 }}>{title}</div>
          <div style={{ display: 'flex', marginTop: 28, fontSize: 24, color: '#9aa7b8', fontWeight: 600 }}>{g.readingMinutes} min read · scatterdrop.com</div>
        </div>
        <div style={{ position: 'absolute', right: 90, top: 0, bottom: 0, display: 'flex', alignItems: 'center' }}><Glyph cat={g.category} /></div>
      </div>
    ),
    { width: OG.w, height: OG.h, headers: OG_HEADERS, fonts: await ogFonts().catch(() => undefined) },
  );
}
