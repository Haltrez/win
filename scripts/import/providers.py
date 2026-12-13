"""One adapter per provider: list_games() and fetch(key) -> normalised game dict.

Normalised game dict keys (None when the provider does not publish a value – never guess):
  provider, key, name, rtp, rtpVariants, rtpSource, volatility, volatilityRaw, maxWin, releaseDate,
  releaseDatePrecision, reels, winType, hitRate, bonusRate, demoUrl, image, imageBias, sources, text, skip
"""
from __future__ import annotations

import datetime
import json
import re

from common import clean_name, fetch, int_x, meta, num, text_of

VOL_WORD = {
    'low': 'low', 'low-medium': 'medium-low', 'medium-low': 'medium-low', 'medium low': 'medium-low',
    'medium': 'medium', 'medium-high': 'medium-high', 'medium high': 'medium-high', 'high': 'high',
    'very high': 'very-high', 'very-high': 'very-high', 'extreme': 'very-high', 'insane': 'very-high',
}
VOL_5 = {1: 'low', 2: 'medium-low', 3: 'medium', 4: 'high', 5: 'very-high'}


def base(provider: str, key: str, name: str) -> dict:
    return {
        'provider': provider, 'key': key, 'name': clean_name(name), 'rtp': None, 'rtpVariants': [], 'rtpSource': None,
        'volatility': None, 'volatilityRaw': None, 'maxWin': None, 'releaseDate': None, 'releaseDatePrecision': None,
        'reels': None, 'winType': None, 'hitRate': None, 'bonusRate': None, 'demoUrl': None, 'image': None,
        'imageBias': 0.3, 'sources': [], 'text': '', 'skip': None,
    }


def sitemap_urls(url: str, pattern: str) -> list[tuple[str, str | None]]:
    xml = fetch(url)
    out = []
    for block in re.findall(r'<url>(.*?)</url>', xml, re.S):
        loc = re.search(r'<loc>([^<]+)</loc>', block)
        lm = re.search(r'<lastmod>([^<]+)</lastmod>', block)
        if loc and re.search(pattern, loc.group(1)):
            out.append((loc.group(1).strip(), lm.group(1)[:10] if lm else None))
    return out


# ------------------------------------------------------------------ Pragmatic Play
class Pragmatic:
    id = 'pragmatic-play'

    def list_games(self):
        idx = fetch('https://www.pragmaticplay.com/sitemap_index.xml')
        maps = re.findall(r'<loc>([^<]*games-sitemap\d*\.xml)</loc>', idx)
        games = []
        for m in maps:
            games += [(re.search(r'/games/([^/]+)/?$', u).group(1), u, lm) for u, lm in sitemap_urls(m, r'/en/games/[^/]+/?$')]
        return games

    def fetch(self, key):
        url = f'https://www.pragmaticplay.com/en/games/{key}/'
        page = fetch(url)
        t = text_of(page)
        title = meta(page, 'og:title') or key
        g = base(self.id, key, re.sub(r'\s*(Slot Demo|Slot|Videoslot)?\s*(\||by|from)?\s*Pragmatic Play.*$', '', title))
        sym = re.search(r'gameSymbol=([a-z0-9_]+)', page)
        if not sym:
            g['skip'] = 'no demo symbol (not a slot or not released)'
            return g
        g['rtp'] = num((re.search(r'RTP: \| ([\d.,]+)\s*%', t) or [None, None])[1])
        vol = re.search(r'Volatility: \| ([A-Za-z -]+?) \|', t)
        if vol:
            g['volatilityRaw'] = vol.group(1).strip()
            g['volatility'] = VOL_WORD.get(g['volatilityRaw'].lower())
        # Max win: only when every "Nx" max-win statement on the page agrees.
        wins = {int_x(x) for x in re.findall(r'max(?:imum)?\.? win(?: potential)?(?: of)?(?: up to)?:?\s*\|?\s*([\d,. ]+)\s*x', t, re.I)}
        wins = {w for w in wins if w and w >= 50}
        g['maxWin'] = wins.pop() if len(wins) == 1 else None
        img = meta(page, 'og:image') or ''
        d = re.search(r'/uploads/(\d{4})/(\d{2})/', img)
        if d:
            g['releaseDate'], g['releaseDatePrecision'] = f'{d.group(1)}-{d.group(2)}-01', 'month'
        g['demoUrl'] = f'https://demogamesfree.pragmaticplay.net/gs2c/openGame.do?gameSymbol={sym.group(1)}&lang=en&cur=USD&jurisdiction=99'
        g['image'] = f'https://common-static.ppgames.net/game_pic/rec/325/{sym.group(1)}.png'
        g['imageFallback'] = img or None
        g['imageBias'] = 0.5
        g['sources'] = [url]
        i = t.find('Back to Games')
        g['text'] = t[max(0, i):i + 3500]
        return g


# ------------------------------------------------------------------ BGaming
class BGaming:
    """bgaming.com game pages. Since the 2026-12 "Players Hub" redesign the game's own figures sit in one
    <div class="game-hero-stats"> block right after the description: Game Type, RTP, Max.multiplier, Max Win (EUR),
    Release Date, Volatility. Lines, Hit Rate, FS Rate and the game ID moved to the operators' portal
    (b2b.bgaming.com, login only) and are no longer public, so they stay None unless the page carries them again.
    The "You might also like" cards further down list OTHER games' RTP/volatility and must never be read.
    The pre-redesign layout (a "| Details |" heading followed by the same pairs plus Lines / Hit Rate / FS Rate / ID)
    is still understood as a fallback."""
    id = 'bgaming'
    KEYS = ('Game Type', 'Hit Rate', 'Lines', 'Max.multiplier', 'Volatility', 'Max Win', 'ID', 'RTP', 'Release Date', 'FS Rate', 'Bonus Rate')
    UNITS = ('%', 'x', '€', 'EUR')

    def list_games(self):
        idx = fetch('https://bgaming.com/sitemap.xml')
        maps = [u for u in re.findall(r'<loc>([^<]+)</loc>', idx) if 'game' in u] or ['https://bgaming.com/sitemap.xml']
        out = []
        for m in maps:
            out += [(re.search(r'/games/([^/?#]+)', u).group(1), u, lm) for u, lm in sitemap_urls(m, r'/games/[^/]+/?$')]
        return out

    def details(self, page: str, t: str) -> dict | None:
        """Label -> value pairs of THIS game's stats block, or None when no such block is on the page."""
        hero = re.search(r'<div class="game-hero-stats".*?(?=<aside|</section>)', page, re.S)
        if hero:
            seg = text_of(hero.group(0))
        else:  # pre-2026-12 layout
            i = t.find('| Details |')
            if i < 0:
                return None
            seg = t[i + 11: i + 900].split('Real-Time')[0].split('PLAY DEMO')[0]
        tok = [x.strip() for x in seg.split('|') if x.strip() and x.strip() not in self.UNITS]
        d, cur = {}, None
        for x in tok:
            if x in self.KEYS:
                cur = x
                d[cur] = ''
            elif cur:
                d[cur] = (d[cur] + ' ' + x).strip()
        return d if 'RTP' in d else None

    def fetch(self, key):
        url = f'https://bgaming.com/games/{key}'
        return self.parse(fetch(url), key, url)

    def parse(self, page: str, key: str, url: str) -> dict:
        t = text_of(page)
        g = base(self.id, key, (meta(page, 'og:title') or key).split('|')[0])
        d = self.details(page, t)
        if d is None:
            # Never fall back to numbers found elsewhere on the page (catalogue cards, live-RTP widgets).
            g['skip'] = 'game details block not found (page layout changed?)'
            d = {}
        if 'slot' not in d.get('Game Type', 'slots').lower():  # "Slots", "Exclusive Slots"; Casual / Scratch / Cards are skipped
            g['skip'] = f"not a slot ({d.get('Game Type')})"
        g['rtp'] = num(d.get('RTP'))
        g['volatilityRaw'] = d.get('Volatility')
        g['volatility'] = VOL_WORD.get((d.get('Volatility') or '').strip().lower())
        g['maxWin'] = int_x(d.get('Max.multiplier'))
        g['hitRate'] = num(d.get('Hit Rate'))
        g['bonusRate'] = num(d.get('FS Rate') or d.get('Bonus Rate'))
        if d.get('Lines'):
            g['winType'] = f"{d['Lines']} paylines" if re.fullmatch(r'\d+', d['Lines']) else d['Lines']
        if d.get('Release Date'):
            try:
                g['releaseDate'] = datetime.datetime.strptime(d['Release Date'], '%b %d, %Y').strftime('%Y-%m-%d')
                g['releaseDatePrecision'] = 'day'
            except ValueError:
                pass
        # The game's own demo link sits in the hero section; the recommendation cards below carry other games' demos.
        cut = page.find('you-might-also-like')
        demo = re.search(r'https://demo\.bgaming-network\.com/play/([A-Za-z0-9_]+)/FUN', page if cut < 0 else page[:cut])
        gid = d.get('ID') or (demo.group(1) if demo else None)
        if not gid:
            g['skip'] = g['skip'] or 'no demo ID'
        g['demoUrl'] = f'https://demo.bgaming-network.com/play/{gid}/FUN?server=demo' if gid else None
        # Art: og:image (old layout) or the portrait 1020x1280 key art from the hero (largest srcset candidate).
        art = re.search(r'<img[^>]+class="image-30"[^>]*>', page)
        cands = re.findall(r'(https://[^\s,"]+)\s+(\d+)w', art.group(0)) if art else []
        portrait = max(cands, key=lambda c: int(c[1]))[0] if cands else (re.search(r'src="([^"]+)"', art.group(0)).group(1) if art else None)
        banner = re.search(r'<img[^>]+header_image[^>]*src="([^"]+)"', page) or re.search(r'<img[^>]+src="([^"]+)"[^>]+header_image', page)
        g['image'] = meta(page, 'og:image') or portrait
        g['imageFallback'] = banner.group(1) if banner else None
        g['sources'] = [url]
        # Official description + feature list + FAQ (what the hero and the "Features"/"FAQ" sections say about THIS game).
        a, b = t.find('| Show all |'), t.find('| Demo play |')
        desc = t[a + 12: b] if 0 <= a < b else ''
        k = desc.rfind(f"| {g['name']} |")  # edition pickers ("Basic | St.Valentine | ...") precede the game's own heading
        desc = desc[k + 1:] if k >= 0 else desc
        fi = t.find('| Features |', max(t.find('| Screenshots |'), 0))
        ym = t.find('| You might also like |')
        more = t[fi: ym if ym > fi else fi + 4000] if fi >= 0 else ''
        g['text'] = (desc + ' ' + more).strip()[:4500] if (desc or more) else (t[t.find('| Details |') - 3500: t.find('| Details |') + 2500] if '| Details |' in t else t[:4000])
        return g


# ------------------------------------------------------------------ Hacksaw Gaming
class Hacksaw:
    id = 'hacksaw-gaming'

    def list_games(self):
        page = fetch('https://www.hacksawgaming.com/games')
        keys = sorted(set(re.findall(r'href="/games/([^"/?#]+)"', page)))
        return [(k, f'https://www.hacksawgaming.com/games/{k}', None) for k in keys]

    def fetch(self, key):
        url = f'https://www.hacksawgaming.com/games/{key}'
        page = fetch(url)
        t = text_of(page)
        title = re.search(r'<title>([^<|]+)', page)
        g = base(self.id, key, title.group(1) if title else key)
        gid = re.search(r'data-gameid="(\d+)"', page)
        if not gid:
            g['skip'] = 'no game id'
            return g
        gid = gid.group(1)
        # First 'GAME DATA' in real markup – the <meta description>/og/twitter tags embed a copy truncated at
        # 'RTPs: 96.20%,...', which would hide the second RTP and the release date (and can cut a max win short).
        gi = next((m.start() for m in re.finditer('GAME DATA', page)
                   if page.rfind('<', 0, m.start()) <= page.rfind('>', 0, m.start())), -1)
        gd = None
        if gi >= 0:
            seg = re.sub(r'<[^>]+>', '', page[gi + 9: gi + 4000])
            seg = re.sub(r'\s+', ' ', __import__('html').unescape(seg)).split('©')[0]
            gd = seg if 'Max win' in seg or 'RTP' in seg else None
        if gd:
            s = gd
            v = re.search(r'Volatility:\s*(\d)\s*/\s*5', s)
            if v:
                g['volatility'], g['volatilityRaw'] = VOL_5.get(int(v.group(1))), f'{v.group(1)}/5'
            w = re.search(r'Wintype:\s*(.+?)\s*(?=Max win|RTP|Volatility|$)', s)
            g['winType'] = w.group(1).strip() if w else None
            if not g['winType']:  # some pages write "Paylines: 24 unique lines" instead of a "Wintype:" row
                pl = re.search(r'Paylines:\s*(\d[\d,]*)\s*(?:unique\s+)?(?:pay)?lines', s, re.I)
                g['winType'] = f'{pl.group(1)} paylines' if pl else None
            m = re.search(r'Max win:\s*([\d,. ]+)x', s)
            g['maxWin'] = int_x(m.group(1)) if m else None
            r = re.search(r'RTPs?:\s*([\d.,;%\s]+)', s)  # "RTP: 96.2%" or "RTPs: 96.22%, 94.16%, 92%"
            if r:
                # decimals with or without "%" ("88.26"), whole numbers only with "%" ("96%", "94.%")
                rtps = [float(a) for a, pct in re.findall(r'(\d{2}(?:\.\d+)?)\.?\s*(%?)', r.group(1)) if '.' in a or pct]
                rtps = [x for x in rtps if 80 <= x <= 99.9]
                if rtps:
                    g['rtp'], g['rtpVariants'], g['rtpSource'] = rtps[0], rtps[1:], 'provider'
            d = re.search(r'Release Date:\s*(?:([A-Za-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?|(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+)),?\s+(\d{4})', s)
            if d:
                mon, day = (d.group(1), d.group(2)) if d.group(1) else (d.group(4), d.group(3))
                try:
                    g['releaseDate'] = datetime.datetime.strptime(f'{mon[:3]} {day} {d.group(5)}', '%b %d %Y').strftime('%Y-%m-%d')
                except ValueError:
                    pass
        else:
            # No GAME DATA block: use the game's own description ("Maxwin: 10, 000x", "Volatility: 3/5").
            m = re.search(r'Maxwin: \| ([\d, ]+)x', t) or re.search(r'max win of ([\d, ]+) times', t, re.I)
            g['maxWin'] = int_x(m.group(1)) if m else None
            v = re.search(r'Volatility: \| (\d)\s*/\s*5', t)
            if v:
                g['volatility'], g['volatilityRaw'] = VOL_5.get(int(v.group(1))), f'{v.group(1)}/5'
        g['demoUrl'] = (f'https://static-live.hacksawgaming.com/{gid}/{{version}}/index.html?language=en&channel=desktop&gameid={gid}'
                        '&mode=2&token=demo&currency=EUR&partner=demo&env=https%3A%2F%2Frgs-demo.hacksawgaming.com%2Fapi'
                        '&realmoneyenv=https%3A%2F%2Frgs-demo.hacksawgaming.com%2Fapi')
        g['image'] = f'https://www-live.hacksawgaming.com/casino_thumbnails/{gid}.jpg'
        g['sources'] = [url]
        g['gameId'] = gid
        i = t.find(g['name'])
        g['text'] = t[max(0, i): i + 4000]
        # Missing figures are shown as "Not published"; only skip pages with no usable description at all.
        if g['maxWin'] is None and g['volatility'] is None and g['rtp'] is None and len(g['text']) < 400:
            g['skip'] = 'no official game data or description'
        return g


# ------------------------------------------------------------------ Nolimit City
NLC_VOL = lambda x: None if x is None else 'medium' if x < 9.9 else 'high' if x < 17.3 else 'very-high'
NLC_LABEL = lambda x: None if x is None else 'Medium' if x < 9.9 else 'High' if x < 17.3 else 'Extreme' if x < 27.3 else 'Insane'


class Nolimit:
    id = 'nolimit-city'

    def list_games(self):
        idx = fetch('https://nolimitcity.com/sitemap.xml')
        maps = re.findall(r'<loc>([^<]+)</loc>', idx)
        out = []
        for m in maps:
            out += [(re.search(r'/games/([^/?#]+)', u).group(1), u, lm) for u, lm in sitemap_urls(m, r'/games/[^/]+/?$')]
        return out

    def fetch(self, key):
        url = f'https://nolimitcity.com/games/{key}'
        page = fetch(url)
        d = json.loads(re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', page, re.S).group(1))
        q = d['props']['pageProps']['initialState']['cmsApi']['queries']
        gd = [v['data'] for v in q.values() if isinstance(v.get('data'), dict) and 'math' in v['data']][0]
        g = base(self.id, key, gd['name'])
        m = gd.get('math') or {}
        if gd.get('vertical') != 'slots' or not m.get('rtp'):
            g['skip'] = 'not a released slot with published maths'
        g['rtp'] = m.get('rtp')
        g['volatility'] = NLC_VOL(m.get('volatility'))
        g['volatilityRaw'] = NLC_LABEL(m.get('volatility'))
        g['maxWin'] = int_x(str(m.get('maxPayout') or ''))
        g['hitRate'] = round(100 / float(m['hitFrequency']), 2) if m.get('hitFrequency') else None
        g['releaseDate'] = (gd.get('releaseDate') or '')[:10] or None
        g['releaseDatePrecision'] = 'day' if g['releaseDate'] else None
        rr = (gd.get('information') or {}).get('rowsReels') or ''
        nums = re.findall(r'\d+', rr)
        if len(nums) >= 3 and 'up to' not in rr:
            g['reels'] = f'{len(nums)}x{nums[0]}' if len(set(nums)) == 1 else '-'.join(nums)
        g['xMechanics'] = [x['name'] for x in gd.get('xMechanics') or []]
        g['bonusBuy'] = bool(gd.get('hasBonusBuy'))
        g['demoUrl'] = f"https://demo.nolimitcdn.com/loader/game-loader.html?operator=FANPAGE_DEMO&game={gd['tableId']}&language=en&device=desktop"
        g['image'] = (gd.get('icon') or {}).get('url')
        g['sources'] = [url]
        feats = ' / '.join(f"{f['name']}: {re.sub(r'\s+', ' ', f.get('description') or '')}" for f in gd.get('features') or [] if 'Bonus Buy' not in f['name'])
        g['text'] = (gd.get('description') or '') + '\n' + feats[:3500]
        return g


# ------------------------------------------------------------------ Thunderkick
class Thunderkick:
    id = 'thunderkick'
    # (label on the page, lowercased) -> how the value is written. Capitalised labels are symbol-count mechanics
    # ("5+" / "5 or more" -> "Cluster pays (5+ symbols)"); lowercase ones are suffixes for a number ("4096 ways").
    WIN_LABELS = [('pay lines', 'paylines'), ('paylines', 'paylines'), ('fixed pay lines', 'paylines'), ('fixed paylines', 'paylines'),
                  ('connecting paylines', 'connecting paylines'), ('connecting pay lines', 'connecting paylines'),
                  ('pay ways', 'ways'), ('payways', 'ways'), ('ways', 'ways'), ('connecting pay ways', 'connecting ways'),
                  ('cluster pay', 'Cluster pays'), ('cluster pays', 'Cluster pays'), ('cluster', 'Cluster pays'),
                  ('scatter pay', 'Scatter pays'), ('scatter pays', 'Scatter pays'), ('occurrence pay', 'Occurrence pays')]
    LABELS = {'rtp', 'reels', 'rees', 'volatility', 'max exposure'} | {k for k, _ in WIN_LABELS}

    def is_label(self, p: str) -> bool:
        return p.lower() in self.LABELS

    def list_games(self):
        return [(u.rstrip('/').rsplit('/', 1)[1], u, lm) for u, lm in sitemap_urls('https://www.thunderkick.com/games-sitemap.xml', r'/games/[^/]+/?$')]

    def fetch(self, key):
        import html as H
        url = f'https://www.thunderkick.com/games/{key}/'
        page = fetch(url)
        t = text_of(page)
        g = base(self.id, key, (re.search(r'<title>([^<]*)</title>', page) or [None, key])[1].replace(' - Thunderkick', ''))
        gd = t.find('| Game details')
        if gd < 0:
            g['skip'] = 'no public game details (client-area only)'
            return g
        parts = [p.strip() for p in t[gd + 15: t.find('| Share:', gd)].split('|') if p.strip()]
        # "Game details" rows are label/value pairs; a few pages swap the two cells ("5 | Reels"), so pair each known
        # label with its neighbour that is not itself a label instead of trusting the position.
        kv = {}
        for i, p in enumerate(parts):
            if self.is_label(p):
                nxt = parts[i + 1] if i + 1 < len(parts) else None
                prv = parts[i - 1] if i > 0 else None
                if nxt is not None and not self.is_label(nxt):
                    kv[p.lower()] = nxt
                elif prv is not None and not self.is_label(prv):
                    kv[p.lower()] = prv
        r = re.findall(r'\d+[.,]\d+|\d+', kv.get('rtp', ''))
        g['rtp'] = float(r[-1].replace(',', '.')) if r else None
        g['volatilityRaw'] = kv.get('volatility')
        g['volatility'] = VOL_WORD.get((kv.get('volatility') or '').lower())  # numeric scores ("55") stay unmapped
        g['maxWin'] = int_x(kv.get('max exposure'))
        reels = kv.get('reels') or kv.get('rees')
        # "6" -> "6 reels"; an irregular layout such as "6-7-6-7-6-7-6" (rows per reel) is kept as published
        g['reels'] = f'{reels} reels' if reels and re.fullmatch(r'\d+', reels) else (reels if reels and re.fullmatch(r'\d+(-\d+)+', reels) else None)
        for k, lab in self.WIN_LABELS:
            if k in kv:
                v = kv[k]
                if v.lower() in ('not applicable', 'n/a', '-', '–'):
                    break  # the provider says the concept does not apply – nothing to store
                cm = re.match(r'^(\d+)\s*(\+|or more)', v)
                g['winType'] = f'{lab} ({cm.group(1)}+ symbols)' if cm and lab[0].isupper() else (f'{v} {lab}' if re.fullmatch(r'[\d ,]+', v) else v)
                break
        dm = re.search(r"data-play-game='([^']+)'", page)
        demo = json.loads(H.unescape(dm.group(1))).get('d') if dm else None
        g['demoUrl'] = H.unescape(demo) if demo and 'forfun.thunderkick.com' in demo else None
        # thunderkick.com publishes no icon files: the game's featured image (og:image = the hero cover, a 16:9 game banner)
        # is the key art; the first gallery screenshot (<Stem>_<scene>-768x432.png) is the fallback.
        shots = re.findall(r'<img[^>]+src="(https://www\.thunderkick\.com/wp-content/uploads/[^"]+)"', page[page.find('game-image-slider'):]) if 'game-image-slider' in page else []
        g['image'] = meta(page, 'og:image') or (shots[0] if shots else None)
        g['imageFallback'] = shots[0] if shots and shots[0] != g['image'] else None
        g['imageBias'] = 0.5
        g['sources'] = [url]
        pg = t.find('| Play Game | X |')
        g['text'] = t[pg + 16: gd] if pg > 0 else t[:3000]
        if 'heads will roll' in g['name'].lower() or 'crash' in g['text'].lower()[:400]:
            g['skip'] = 'not a slot'
        return g



# ------------------------------------------------------------------ Wazdan
class Wazdan:
    """wazdan.com game pages have a "Game Info" block (Reels / Lines, RTP, Max Win, Volatility, Theme, Release date).
    Their demo launcher only runs on wazdan.com (it redirects elsewhere and the site forbids framing), so demoUrl stays
    None and demoLink points visitors to the official game page, where the free demo is."""
    id = 'wazdan'

    def list_games(self):
        idx = fetch('https://wazdan.com/sitemap_index.xml')
        maps = [m for m in re.findall(r'<loc>([^<]+)</loc>', idx) if re.search(r'games?[-_]sitemap', m)]
        games = []
        for m in maps:
            games += [(re.search(r'/games/([^/]+)/?$', u).group(1), u, lm) for u, lm in sitemap_urls(m, r'wazdan\.com/games/[^/]+/?$')]
        return games

    def fetch(self, key):
        url = f'https://wazdan.com/games/{key}'
        page = fetch(url)
        t = text_of(page)
        title = meta(page, 'og:title') or key
        g = base(self.id, key, re.sub(r'\s*[-|–]\s*Wazdan.*$', '', title))
        i = t.find('Game Info')
        info = t[i:i + 900] if i >= 0 else ''
        kv = dict((k.strip().lower(), v.strip()) for k, v in re.findall(r'\| ([A-Za-z /]+): \| ([^|]+?) (?=\|)', info))
        gt = kv.get('game type', '')
        if gt and gt.lower() != 'slots':
            g['skip'] = f'not a slot ({gt})'
            return g
        r = re.search(r'RTP: \| ([\d.]+)', info)
        if r and 80 <= float(r.group(1)) <= 99.9:
            g['rtp'], g['rtpSource'] = float(r.group(1)), 'provider'
        m = re.search(r'Max Win: \| ([\d,. ]+)x', info)
        g['maxWin'] = int_x(m.group(1)) if m else None
        v = kv.get('volatility')
        if v:
            g['volatilityRaw'] = v
            g['volatility'] = VOL_WORD.get(v.lower())
        # "Reels / Lines: 9 / 0" (line games) or "Reels / Ways to Win: 6 / 46656" (ways games); 0 = no lines/ways
        rl, unit = (kv.get('reels / lines'), 'lines') if kv.get('reels / lines') else (kv.get('reels / ways to win'), 'ways')
        if rl:
            reels, _, lines = (x.strip() for x in rl.partition('/'))
            g['reelCount'] = int(reels) if reels.isdigit() else None  # count only (reels_of() writes it as "<n> reels")
            g['winType'] = f'{lines} {unit}' if lines.isdigit() and int(lines) > 0 else None
        d = re.search(r'Release date: \| (\d{4}-\d{2}-\d{2})', info)
        if d:
            g['releaseDate'], g['releaseDatePrecision'] = d.group(1), 'day'
        g['theme'] = kv.get('theme')
        # og:image is often a generic company photo; use the game's own 600x450 icon (filename matches the name).
        want = re.sub(r'[^a-z0-9]', '', g['name'].lower())
        icons = sorted(set(re.findall(r'https://wazdan\.com/wp-content/uploads/[^"\' )]*?_icon_[^"\' )]*', page)))
        stem = lambda u: re.sub(r'[^a-z0-9]', '', u.rsplit('/', 1)[-1].split('_icon_')[0].lower())
        g['image'] = next((u for u in icons if stem(u) == want), None) or next((u for u in icons if want.startswith(stem(u)) and len(stem(u)) > 5), None)
        g['imageBias'] = 0.5
        g['demoUrl'] = None
        g['demoLink'] = url
        g['sources'] = [url]
        g['text'] = t[:i] if i > 0 else t[:4000]
        if not g['image']:
            g['skip'] = 'no official image'
        return g


ADAPTERS = {a.id: a for a in (Pragmatic(), BGaming(), Hacksaw(), Nolimit(), Thunderkick(), Wazdan())}


def reels_of(g: dict) -> str | None:
    """The 'reels' value to store for a normalised game: the grid when the provider states one ("5x3"), else the
    published reel count as "<n> reels" (Thunderkick's form; Wazdan publishes only "Reels / Lines: 9 / 0").
    Never builds an NxM grid from a count."""
    if g.get('reels'):
        return g['reels']
    n = g.get('reelCount')
    return (f'{n} reel' if n == 1 else f'{n} reels') if isinstance(n, int) and n > 0 else None
