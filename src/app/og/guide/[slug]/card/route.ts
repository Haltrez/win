import sharp from 'sharp';
import { getGuides } from '@/lib/data';
import { OG_HEADERS } from '@/lib/og';
import { GET as shareImage } from '../route';

/**
 * Small WebP of the guide artwork for on-page cards. The 1200px PNG is only for social previews (~700 KB), and Vercel's
 * image optimizer returns generated images unresized, so the small version is made here.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-static';
export const revalidate = 604800;
export const dynamicParams = false;
export function generateStaticParams() { return getGuides().map((g) => ({ slug: g.slug })); }

export async function GET(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const res = await shareImage(req, ctx);
  if (!res.ok) return res;
  const webp = await sharp(Buffer.from(await res.arrayBuffer())).resize(760).webp({ quality: 72 }).toBuffer();
  return new Response(new Uint8Array(webp), { headers: { ...OG_HEADERS, 'Content-Type': 'image/webp' } });
}
