#!/usr/bin/env python3
"""Re-check official data for slots already on the site and report differences (data drift).

  python3 scripts/import/recheck.py --per-provider 15                  # oldest lastVerified first, report only
  python3 scripts/import/recheck.py --per-provider 15 --apply          # also write the changes + bump lastVerified
  python3 scripts/import/recheck.py --providers wazdan --slots 9-balls,one-coin --apply --fill-only

Compared fields (FIELDS): RTP, RTP variants, volatility, max win, plus demo availability. With --apply, provider
values replace ours and lastVerified/updatedAt are set to today; slots whose source page is gone are only reported.
A FIELDS value the page no longer states (or the parse missed) is never deleted: it is reported as "~ … kept".
Fill-only fields (FILL_ONLY): releaseDate, reels, winType, hitRate, bonusRate are written only when ours is null and
the provider publishes a value – they never overwrite or delete an existing value. --fill-only restricts --apply to
these fields (FIELDS differences are then reported, not written).
Safety guard: a slot is reported and NOT written at all (lastVerified untouched) when the parse looks wrong – the RTP
moves by more than 1 percentage point, volatilityRaw is longer than 20 characters (page text instead of a label),
the max win changes by more than 10x, or the adapter could not use a page that is our recorded official source.
Review text is never changed automatically – if a number in the review text changed, fix the wording by hand.
Files are rewritten atomically (temp file + os.replace) with their existing indent and key order.
"""
from __future__ import annotations

import argparse
import datetime
import glob
import json
import os
import re
import sys
import tempfile

sys.path.insert(0, os.path.dirname(__file__))
from common import CONTENT, ROOT  # noqa: E402
from providers import ADAPTERS, reels_of  # noqa: E402

KEY_FROM_SOURCE = {
    'pragmatic-play': r'pragmaticplay\.com/en/games/([^/]+)',
    'bgaming': r'bgaming\.com/games/([^/?#]+)',
    'hacksaw-gaming': r'hacksawgaming\.com/games/([^/?#]+)',
    'nolimit-city': r'nolimitcity\.com/games/([^/?#]+)',
    'thunderkick': r'thunderkick\.com/games/([^/?#]+)',
    'wazdan': r'wazdan\.com/games/([^/?#]+)',
}
FIELDS = ('rtp', 'rtpVariants', 'volatility', 'maxWin')
FILL_ONLY = ('releaseDate', 'reels', 'winType', 'hitRate', 'bonusRate')
# Guard thresholds – a parse that trips one of these is reported, never applied.
MAX_RTP_JUMP = 1.0        # percentage points
MAX_VOL_RAW_LEN = 20      # characters ("Very high" is 9; navigation text is far longer)
MAX_WIN_RATIO = 10        # old/new or new/old
# Key order of a slot file (build.py's order); a new key is inserted after the nearest preceding key the slot has.
ORDER = ['slug', 'name', 'provider', 'rtp', 'rtpSource', 'rtpVariants', 'volatilitySource', 'maxWinSource', 'volatility', 'maxWin',
         'releaseDate', 'releaseDatePrecision', 'reels', 'paylines', 'winType', 'hitRate', 'bonusRate', 'mechanics', 'themes', 'features',
         'review', 'pros', 'cons', 'demoUrl', 'demoLink', 'image', 'related', 'tryNext', 'sources', 'verified', 'lastVerified',
         'updatedAt', 'author', 'addedAt']


def place(s: dict, k: str, v) -> dict:
    """s with s[k] = v, keeping the existing key order (a new key goes after the nearest preceding ORDER key present)."""
    if k in s:
        s[k] = v
        return s
    before = [x for x in ORDER[: ORDER.index(k)] if x in s] if k in ORDER else []
    anchor = before[-1] if before else None
    out = {} if anchor else {k: v}
    for kk, vv in s.items():
        out[kk] = vv
        if kk == anchor:
            out[k] = v
    return out


def write_slot(path: str, s: dict) -> None:
    """Atomic rewrite with the file's own indent (1 or 2 spaces) – another process may be reading the folder."""
    ind = 2
    try:
        with open(path) as fh:
            fh.readline()
            second = fh.readline()
        ind = (len(second) - len(second.lstrip(' '))) or 2
    except OSError:
        pass
    fd, tmp = tempfile.mkstemp(prefix=f'.{os.path.basename(path)}.', suffix='.tmp', dir=os.path.dirname(path))
    with os.fdopen(fd, 'w') as fh:
        json.dump(s, fh, indent=ind, ensure_ascii=False)
        fh.write('\n')
    os.replace(tmp, path)


def suspicious(diffs: dict, g: dict, sourced: bool) -> list[str]:
    out = []
    if 'rtp' in diffs:
        o, n = diffs['rtp']
        if isinstance(o, (int, float)) and isinstance(n, (int, float)) and abs(n - o) > MAX_RTP_JUMP:
            out.append(f'rtp {o} → {n} moves more than {MAX_RTP_JUMP} pp')
    raw = g.get('volatilityRaw')
    if raw and len(str(raw)) > MAX_VOL_RAW_LEN:
        out.append(f'volatilityRaw looks like page text ({str(raw)[:40]!r}…)')
    if 'maxWin' in diffs:
        o, n = diffs['maxWin']
        if o and n and max(o, n) / min(o, n) > MAX_WIN_RATIO:
            out.append(f'maxWin {o} → {n} changes more than {MAX_WIN_RATIO}x')
    if sourced and g.get('skip'):
        out.append(f'adapter could not use our official source page: {g["skip"]}')
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--per-provider', type=int, default=15)
    ap.add_argument('--apply', action='store_true')
    ap.add_argument('--fill-only', action='store_true', help='with --apply: write only FILL_ONLY fields (report the rest)')
    ap.add_argument('--providers', default=','.join(KEY_FROM_SOURCE), help='comma-separated provider ids')
    ap.add_argument('--slots', default='', help='comma-separated slugs to check instead of the oldest-verified ones')
    a = ap.parse_args()
    today = datetime.date.today().isoformat()
    report = []
    only = {x.strip() for x in a.providers.split(',') if x.strip()}
    wanted = {x.strip() for x in a.slots.split(',') if x.strip()}
    for pid, pat in KEY_FROM_SOURCE.items():
        if pid not in only:
            continue
        files = glob.glob(os.path.join(CONTENT, pid, '*.json'))
        slots = sorted((json.load(open(f)) | {'_f': f} for f in files), key=lambda s: s.get('lastVerified') or '0000')
        slots = [s for s in slots if s['slug'] in wanted] if wanted else slots[: a.per_provider]
        for s in slots:
            m = next((re.search(pat, u) for u in s.get('sources', []) if re.search(pat, u)), None)
            key = m.group(1) if m else s['slug']  # seed slots without an official source: try the slug
            try:
                g = ADAPTERS[pid].fetch(key)
                if g.get('skip') and not m:
                    report.append(f'? {pid}/{s["slug"]}: no official page found under /{key} – find the right URL by hand')
                    continue
            except Exception as e:
                report.append(f'? {pid}/{s["slug"]}: source unreachable ({e})')
                continue
            diffs, kept = {}, {}
            for k in FIELDS:
                new = g.get(k) if k != 'rtpVariants' else (g.get(k) or None)
                old = s.get(k) if k != 'rtpVariants' else (s.get(k) or None)
                # Hacksaw: keep third-party RTP labelled as such unless Hacksaw now publishes one
                if k == 'rtp' and new is None and s.get('rtpSource') == 'third-party':
                    continue
                if new is None and old is not None:
                    kept[k] = old  # provider page no longer states it (or the parse missed it) – never delete a value
                    continue
                if new != old:
                    diffs[k] = (old, new)
            fills = {}
            for k in FILL_ONLY:
                new = reels_of(g) if k == 'reels' else g.get(k)
                if new is not None and s.get(k) is None:
                    fills[k] = new
            if bool(g.get('demoUrl')) != bool(s.get('demoUrl')) and pid != 'hacksaw-gaming':
                diffs['demo'] = (bool(s.get('demoUrl')), bool(g.get('demoUrl')))
            bad = suspicious(diffs, g, bool(m))
            if bad:
                detail = ', '.join(f'{k} {o} → {n}' for k, (o, n) in diffs.items())
                report.append(f'!! {pid}/{s["slug"]}: NOT applied – suspicious parse: ' + '; '.join(bad) + (f' (would change {detail})' if detail else ''))
                continue
            if diffs:
                report.append(f'≠ {pid}/{s["slug"]}: ' + ', '.join(f'{k} {o} → {n}' for k, (o, n) in diffs.items()))
            if kept:
                report.append(f'~ {pid}/{s["slug"]}: not on the official page any more, kept: ' + ', '.join(f'{k} {v}' for k, v in kept.items()))
            if fills:
                report.append(f'+ {pid}/{s["slug"]}: ' + ', '.join(f'{k} ∅ → {v!r}' for k, v in fills.items()))
            if a.apply:
                f = s.pop('_f')
                changed = False
                if not a.fill_only:
                    for k, (o, n) in diffs.items():
                        if k in FIELDS:
                            if k == 'rtpVariants':
                                s.pop('rtpVariants', None) if not n else s.__setitem__('rtpVariants', n)
                            else:
                                s[k] = n
                            changed = True
                            if k == 'rtp' and n is not None and g.get('rtpSource') == 'provider':
                                s.pop('rtpSource', None)
                                s['verified'] = True
                for k, v in fills.items():
                    s = place(s, k, v)
                    if k == 'releaseDate':
                        s = place(s, 'releaseDatePrecision', g.get('releaseDatePrecision') or 'day')
                    changed = True
                if not m and g.get('sources'):
                    s['sources'] = g['sources']  # seed slot now verified against the official page
                    s['verified'] = s.get('rtpSource') != 'third-party'
                s['lastVerified'] = today
                if changed:
                    s['updatedAt'] = today
                write_slot(f, s)
    print('\n'.join(report) or 'no differences found')


if __name__ == '__main__':
    main()
