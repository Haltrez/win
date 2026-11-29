import { ImageResponse } from 'next/og';
import { getGuide, getGuides, getSlotBySlug, getSlots } from '@/lib/data';
import { getCategory, getCategorySlots } from '@/lib/categories';
import { OG, OG_HEADERS, artUrl, ogFonts } from '@/lib/og';
import type { Slot } from '@/lib/types';

/** 1200x630 thumbnail per guide: real slot artwork (the slots the guide covers) over a blurred, tinted background, with a small category label. No title text – the card shows that. */
export const runtime = 'nodejs';
export const revalidate = 604800;
export const dynamicParams = true;
export function generateStaticParams() { return getGuides().map((g) => ({ slug: g.slug })); }

const G = '#4BB543';
const LABEL: Record<string, string> = { basics: 'Slot basics', mechanics: 'Mechanics', strategy: 'Strategy', 'responsible-gambling': 'Play safe', regional: 'By country', providers: 'Studios', comparisons: 'Comparison' };

/** Slots to picture: the guide's own, then its related lists, then top-rated – always 4 with artwork. */
function pick(g: ReturnType<typeof getGuide>): Slot[] {
  const out: Slot[] = [];
  const add = (s?: Slot) => { if (s?.image && !out.some((x) => x.slug === s.slug)) out.push(s); };
  (g?.relatedSlots ?? []).forEach((slug) => add(getSlotBySlug(slug)));
  (g?.relatedCategories ?? []).forEach((c) => { const cat = getCategory(c); if (cat) getCategorySlots(cat).slice(0, 6).forEach(add); });
  // deterministic filler so every guide looks different: offset by the slug
  const seed = [...(g?.slug ?? '')].reduce((a, ch) => a + ch.charCodeAt(0), 0);
  const all = getSlots().filter((s) => s.image);
  for (let i = 0; out.length < 3 && i < all.length; i++) add(all[(seed + i * 37) % all.length]);
  return out.slice(0, 3);
}

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const g = getGuide(slug);
  if (!g) return new Response('Not found', { status: 404 });
  const own = g.image ? await artUrl(g.image, 1200, 630) : null;
  const slots = own ? [] : pick(g);
  const [bg, ...tiles] = own ? [null] : await Promise.all([artUrl(slots[0]?.image, 1200, 630, 34), ...slots.map((s) => artUrl(s.image, 320, 240))]);
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', position: 'relative', background: '#0b0f17', fontFamily: 'Inter' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {own ? <img src={own} width={OG.w} height={OG.h} style={{ position: 'absolute', left: 0, top: 0 }} alt="" /> : null}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {bg ? <img src={bg} width={OG.w} height={OG.h} style={{ position: 'absolute', left: 0, top: 0 }} alt="" /> : null}
        <div style={{ position: 'absolute', inset: 0, background: own ? 'linear-gradient(180deg, rgba(11,15,23,0) 55%, rgba(11,15,23,.75) 100%)' : 'linear-gradient(90deg, rgba(75,181,67,.35) 0%, rgba(11,15,23,.1) 45%, rgba(11,15,23,.55) 100%)', display: 'flex' }} />
        <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 16, background: G, display: 'flex' }} />
        <div style={{ position: 'absolute', left: 80, top: 64, display: 'flex', gap: 20 }}>
          {tiles.map((t, i) => (
            <div key={i} style={{ display: 'flex', width: 320, height: 240, overflow: 'hidden', border: '2px solid rgba(255,255,255,.18)', boxShadow: '0 16px 40px rgba(0,0,0,.6)', transform: `rotate(${(i % 2 ? 1 : -1) * 2}deg)` }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {t ? <img src={t} width={320} height={240} alt="" /> : <div style={{ display: 'flex', width: 320, height: 240, background: '#1f2937' }} />}
            </div>
          ))}
        </div>
        <div style={{ position: 'absolute', left: 80, top: own ? 480 : 360, display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', padding: '10px 22px', background: G, color: '#03140a', fontSize: 26, fontWeight: 800, fontFamily: 'Sora', letterSpacing: 2, textTransform: 'uppercase' }}>{LABEL[g.category] ?? 'Guide'}</div>
          <div style={{ display: 'flex', marginTop: own ? 16 : 120, fontSize: 24, color: 'rgba(255,255,255,.85)', fontWeight: 600 }}>scatterdrop.com · {g.readingMinutes} min read</div>
        </div>
      </div>
    ),
    { width: OG.w, height: OG.h, headers: OG_HEADERS, fonts: await ogFonts().catch(() => undefined) },
  );
}
