import type { ReactNode } from 'react';

/** Scatter Drop-themed artwork for the five free table games (dark card, green accent). Inline SVG: crisp at any size, no image requests. */
const G = '#4BB543', INK = '#03140a', CARD = '#f5f7fa', EDGE = '#c9d2df', DARK = '#0b0f17';

const Frame = ({ children, label }: { children: ReactNode; label: string }) => (
  <svg viewBox="0 0 240 120" role="img" aria-label={label} className="tg-art">
    <defs>
      <linearGradient id="tgbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#111823" /><stop offset="1" stopColor="#0b0f17" /></linearGradient>
      <pattern id="tggrid" width="12" height="12" patternUnits="userSpaceOnUse"><path d="M12 0H0V12" fill="none" stroke="rgba(255,255,255,.045)" /></pattern>
    </defs>
    <rect width="240" height="120" fill="url(#tgbg)" />
    <rect width="240" height="120" fill="url(#tggrid)" />
    <rect x="0" y="116" width="240" height="4" fill={G} />
    {children}
  </svg>
);

const Card = ({ x, y, r = 0, v, suit, green = false, w = 44, h = 60 }: { x: number; y: number; r?: number; v: string; suit?: string; green?: boolean; w?: number; h?: number }) => (
  <g transform={`rotate(${r} ${x + w / 2} ${y + h / 2})`}>
    <rect x={x} y={y} width={w} height={h} rx="2" fill={green ? G : CARD} stroke={green ? G : EDGE} />
    <text x={x + 6} y={y + 17} fontSize="14" fontWeight="800" fill={green ? INK : (suit === '♥' || suit === '♦' ? '#d7263d' : '#111')} fontFamily="Inter, Arial, sans-serif">{v}</text>
    {suit ? <text x={x + w / 2} y={y + h / 2 + 9} fontSize="22" textAnchor="middle" fill={green ? INK : (suit === '♥' || suit === '♦' ? '#d7263d' : '#111')}>{suit}</text> : null}
  </g>
);

const Chip = ({ x, y, r = 11 }: { x: number; y: number; r?: number }) => (
  <g>
    <circle cx={x} cy={y} r={r} fill={G} />
    <circle cx={x} cy={y} r={r * .62} fill="none" stroke={INK} strokeWidth="1.5" strokeDasharray="4 3" />
    <circle cx={x} cy={y} r={r * .3} fill={INK} />
  </g>
);

export const TableArt: Record<'blackjack' | 'roulette' | 'baccarat' | 'video-poker' | 'casino-holdem', ReactNode> = {
  blackjack: (
    <Frame label="Blackjack: ace and king">
      <Card x={76} y={24} r={-12} v="K" suit="♠" />
      <Card x={110} y={24} r={10} v="A" suit="♠" green />
      <Chip x={190} y={88} /><Chip x={200} y={78} r={10} /><Chip x={182} y={72} r={9} />
      <text x={30} y={100} fontSize="11" fontWeight="800" fill={G} fontFamily="Inter, Arial, sans-serif" letterSpacing="2">3:2</text>
    </Frame>
  ),
  roulette: (
    <Frame label="European roulette wheel">
      <g transform="translate(120 62)">
        <circle r="48" fill="#1a2230" stroke={G} strokeWidth="3" />
        {Array.from({ length: 18 }, (_, i) => (
          <path key={i} d="M0 0 L0 -44 A44 44 0 0 1 15.1 -41.3 Z" fill={i % 2 ? '#0b0f17' : '#1f2a3a'} transform={`rotate(${i * 20})`} />
        ))}
        <path d="M0 0 L0 -44 A44 44 0 0 1 15.1 -41.3 Z" fill={G} />
        <circle r="18" fill="#0b0f17" stroke="rgba(255,255,255,.15)" />
        <circle r="6" fill={G} />
        <circle cx="26" cy="-32" r="4" fill="#fff" />
      </g>
      <Chip x={34} y={92} r={9} /><Chip x={206} y={30} r={9} />
    </Frame>
  ),
  baccarat: (
    <Frame label="Baccarat: player 9, banker 8">
      <Card x={60} y={22} v="9" suit="♦" />
      <Card x={136} y={22} v="8" suit="♣" green />
      <rect x={128} y={86} width={60} height={16} rx="2" fill={G} />
      <text x={158} y={98} fontSize="9" fontWeight="800" fill={INK} textAnchor="middle" fontFamily="Inter, Arial, sans-serif" letterSpacing="1.5">BANKER</text>
      <text x={82} y={98} fontSize="9" fontWeight="800" fill="#c9d2df" textAnchor="middle" fontFamily="Inter, Arial, sans-serif" letterSpacing="1.5">PLAYER</text>
    </Frame>
  ),
  'video-poker': (
    <Frame label="Jacks or Better video poker hand">
      {[['J', '♠', true], ['J', '♥', true], ['7', '♣', false], ['K', '♦', false], ['2', '♠', false]].map(([v, s, held], i) => (
        <g key={i}>
          <Card x={22 + i * 41} y={held ? 16 : 22} v={v as string} suit={s as string} w={34} h={48} />
          {held ? <><rect x={22 + i * 41} y={70} width={34} height={13} fill={G} /><text x={39 + i * 41} y={80} fontSize="8" fontWeight="800" fill={INK} textAnchor="middle" fontFamily="Inter, Arial, sans-serif" letterSpacing="1">HELD</text></> : null}
        </g>
      ))}
      <text x={120} y={106} fontSize="9" fontWeight="700" fill="#8f9bb0" textAnchor="middle" fontFamily="Inter, Arial, sans-serif" letterSpacing="2">9/6 FULL PAY</text>
    </Frame>
  ),
  'casino-holdem': (
    <Frame label="Casino Hold'em: community and hole cards">
      {[['A', '♥'], ['K', '♠'], ['9', '♦']].map(([v, s], i) => <Card key={i} x={64 + i * 40} y={10} v={v} suit={s} w={34} h={46} />)}
      <Card x={88} y={66} r={-8} v="A" suit="♠" w={30} h={42} green />
      <Card x={122} y={66} r={8} v="A" suit="♣" w={30} h={42} />
      <Chip x={196} y={88} /><Chip x={34} y={88} r={9} />
    </Frame>
  ),
};
